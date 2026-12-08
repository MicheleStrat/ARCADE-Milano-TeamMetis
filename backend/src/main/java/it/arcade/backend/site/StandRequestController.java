package it.arcade.backend.site;

import it.arcade.backend.db.ScopedDb;
import it.arcade.backend.error.ApiException;
import it.arcade.backend.error.ValidationErrors;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Richiesta di uno stand senza accesso. Non blocca lo stand, non crea anagrafiche e non dice
 * se la partita IVA e' gia' presente. Nessun limite al numero di invii: non pubblicare cosi'.
 */
@RestController
public class StandRequestController {

    public record StandRequestInput(String standCode, String companyName, String vatNumber, Integer categoryId,
                                    String city, String contactName, String email, Boolean privacyAccepted) {}

    public record StandRequestCreated(String requestNumber) {}

    private static final Pattern STAND_CODE = Pattern.compile("P[0-9]+-[A-Z][0-9]{2}");
    private static final Pattern VAT = Pattern.compile("[0-9A-Z]{8,14}");
    private static final Pattern EMAIL = Pattern.compile("[^@\\s]+@[^@\\s]+\\.[^@\\s]+");

    private record Target(int editionId, int standEditionId) {}

    private final ScopedDb db;

    public StandRequestController(ScopedDb db) {
        this.db = db;
    }

    @PostMapping("/public/stand-requests")
    public ResponseEntity<StandRequestCreated> create(@RequestBody StandRequestInput input) {
        return ResponseEntity.status(HttpStatus.CREATED).body(db.writePublic(jdbc -> {
            ValidationErrors errors = new ValidationErrors();
            String company = text(errors, "companyName", input.companyName(), 200);
            String vat = input.vatNumber() == null ? ""
                    : input.vatNumber().replaceAll("\\s", "").toUpperCase(Locale.ROOT);
            if (!VAT.matcher(vat).matches()) {
                errors.add("vatNumber", "da 8 a 14 lettere o cifre");
            }
            boolean category = input.categoryId() != null && jdbc.sql(
                            "SELECT count(*) FROM core.exhibitor_category WHERE category_id = :id")
                    .param("id", input.categoryId()).query(Integer.class).single() == 1;
            if (!category) {
                errors.add("categoryId", "scegli una categoria");
            }
            String city = text(errors, "city", input.city(), 100);
            String contact = text(errors, "contactName", input.contactName(), 100);
            String email = text(errors, "email", input.email(), 200);
            if (!email.isEmpty() && !EMAIL.matcher(email).matches()) {
                errors.add("email", "indirizzo non valido");
            }
            if (!Boolean.TRUE.equals(input.privacyAccepted())) {
                errors.add("privacyAccepted", "presa visione obbligatoria");
            }
            errors.throwIfAny();

            String code = Optional.ofNullable(input.standCode()).orElse("");
            Optional<Target> target = !STAND_CODE.matcher(code).matches() ? Optional.empty()
                    : SaleEdition.find(jdbc).flatMap(sale -> jdbc.sql("""
                                    SELECT se.stand_edition_id
                                      FROM core.stand_edition se
                                      JOIN core.stand s ON s.stand_id = se.stand_id
                                     WHERE se.edition_id = :edition AND s.stand_code = :code
                                       AND se.commercial_status = 'AVAILABLE'""")
                            .param("edition", sale.editionId())
                            .param("code", code)
                            .query(Integer.class)
                            .optional()
                            .map(id -> new Target(sale.editionId(), id)));
            Target stand = target.orElseThrow(() ->
                    ApiException.unprocessable("STAND_NOT_SELLABLE", "Lo stand non è disponibile"));

            return jdbc.sql("""
                            INSERT INTO core.stand_request (edition_id, stand_edition_id, company_name, vat_number,
                                category_id, city, contact_name, email)
                            VALUES (:edition, :stand, :company, :vat, :category, :city, :contact, :email)
                            RETURNING request_number""")
                    .param("edition", stand.editionId())
                    .param("stand", stand.standEditionId())
                    .param("company", company)
                    .param("vat", vat)
                    .param("category", input.categoryId())
                    .param("city", city)
                    .param("contact", contact)
                    .param("email", email)
                    .query((rs, n) -> new StandRequestCreated(rs.getString(1)))
                    .single();
        }));
    }

    /** Testo obbligatorio, senza spazi ai bordi ne' caratteri di controllo. Restituisce "" se non valido. */
    private static String text(ValidationErrors errors, String field, String value, int max) {
        String clean = value == null ? "" : value.strip();
        String problem = clean.isEmpty() ? "obbligatorio"
                : clean.length() > max ? "al massimo " + max + " caratteri"
                : clean.chars().anyMatch(Character::isISOControl) ? "contiene caratteri non ammessi"
                : null;
        if (problem == null) {
            return clean;
        }
        errors.add(field, problem);
        return "";
    }
}
