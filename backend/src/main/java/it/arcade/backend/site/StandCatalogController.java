package it.arcade.backend.site;

import it.arcade.backend.commercial.PriceListRepository;
import it.arcade.backend.commercial.PricingCalculator;
import it.arcade.backend.commercial.PricingCalculator.PriceItem;
import it.arcade.backend.commercial.PricingCalculator.StandInfo;
import it.arcade.backend.commercial.dto.QuoteLineInput;
import it.arcade.backend.db.DbRole;
import it.arcade.backend.db.ScopedDb;
import it.arcade.backend.error.ApiException;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Catalogo senza accesso: solo stand liberi, nessun dato di espositori. */
@RestController
public class StandCatalogController {

    public record Pavilion(String code, String name, BigDecimal pricePerSqm) {}

    public record Category(int categoryId, String name) {}

    public record Stand(String standCode, String pavilionCode, BigDecimal sqm, String positionType,
                        BigDecimal indicativePrice) {}

    public record Catalog(Integer editionYear, List<Pavilion> pavilions, List<Category> categories,
                          List<Stand> stands) {}

    private record Row(StandInfo info, String pavilionCode) {}

    private final ScopedDb db;
    private final PriceListRepository priceLists;

    public StandCatalogController(ScopedDb db, PriceListRepository priceLists) {
        this.db = db;
        this.priceLists = priceLists;
    }

    @GetMapping("/public/stands")
    public Catalog catalog() {
        return db.read(DbRole.PUBLIC, null, jdbc -> {
            Optional<SaleEdition> sale = SaleEdition.find(jdbc);
            if (sale.isEmpty()) {
                return new Catalog(null, List.of(), List.of(), List.of());
            }
            Map<Integer, PriceItem> items = priceLists.load(jdbc, sale.get().editionId()).orElseThrow().items();
            return new Catalog(sale.get().year(), pavilions(jdbc, items), categories(jdbc),
                    stands(jdbc, sale.get().editionId(), items));
        });
    }

    private static Optional<PriceItem> space(Map<Integer, PriceItem> items, int pavilionId) {
        return items.values().stream()
                .filter(i -> "SPACE".equals(i.itemType()) && Objects.equals(i.pavilionId(), pavilionId))
                .findFirst();
    }

    /** Stessa regola dei preventivi. Senza prezzo (o maggiorazione) nel listino: null, mai zero. */
    private static BigDecimal price(StandInfo stand, Map<Integer, PriceItem> items) {
        Optional<PriceItem> space = space(items, stand.pavilionId());
        if (space.isEmpty()) {
            return null;
        }
        try {
            QuoteLineInput line = new QuoteLineInput(space.get().priceItemId(), stand.standEditionId(),
                    BigDecimal.ONE, null);
            return PricingCalculator.calculate(List.of(line), items, Map.of(stand.standEditionId(), stand),
                    BigDecimal.ZERO).listAmount();
        } catch (ApiException e) {
            return null;
        }
    }

    private static List<Pavilion> pavilions(JdbcClient jdbc, Map<Integer, PriceItem> items) {
        return jdbc.sql("SELECT pavilion_id, code, name FROM core.pavilion ORDER BY code")
                .query((rs, n) -> new Pavilion(rs.getString("code"), rs.getString("name"),
                        space(items, rs.getInt("pavilion_id")).map(PriceItem::unitPrice).orElse(null)))
                .list();
    }

    private static List<Category> categories(JdbcClient jdbc) {
        return jdbc.sql("SELECT category_id, name FROM core.exhibitor_category ORDER BY name")
                .query((rs, n) -> new Category(rs.getInt("category_id"), rs.getString("name")))
                .list();
    }

    private static List<Stand> stands(JdbcClient jdbc, int editionId, Map<Integer, PriceItem> items) {
        return jdbc.sql("""
                        SELECT se.stand_edition_id, s.stand_code, s.pavilion_id, p.code AS pavilion_code,
                               s.sqm, s.position_type
                          FROM core.stand_edition se
                          JOIN core.stand s ON s.stand_id = se.stand_id
                          JOIN core.pavilion p ON p.pavilion_id = s.pavilion_id
                         WHERE se.edition_id = :edition AND se.commercial_status = 'AVAILABLE'
                         ORDER BY s.stand_code""")
                .param("edition", editionId)
                .query((rs, n) -> new Row(new StandInfo(rs.getInt("stand_edition_id"), rs.getString("stand_code"),
                        rs.getInt("pavilion_id"), rs.getBigDecimal("sqm"), rs.getString("position_type")),
                        rs.getString("pavilion_code")))
                .list().stream()
                .map(r -> new Stand(r.info().standCode(), r.pavilionCode(), r.info().sqm(), r.info().positionType(),
                        price(r.info(), items)))
                .toList();
    }
}
