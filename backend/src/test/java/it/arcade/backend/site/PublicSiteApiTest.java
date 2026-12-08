package it.arcade.backend.site;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import it.arcade.backend.support.ApiTest;
import it.arcade.backend.support.Fixtures;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class PublicSiteApiTest extends ApiTest {

    @Autowired ObjectMapper json;

    private static String code(int standEditionId) {
        return Fixtures.owner().queryForObject("""
                SELECT s.stand_code FROM core.stand_edition se JOIN core.stand s USING (stand_id)
                 WHERE se.stand_edition_id = ?""", String.class, standEditionId);
    }

    private JsonNode catalog() throws Exception {
        return json.readTree(mvc.perform(get("/public/stands")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    private static JsonNode stand(JsonNode catalog, String code) {
        for (JsonNode s : catalog.get("stands")) {
            if (code.equals(s.get("standCode").asText())) {
                return s;
            }
        }
        return null;
    }

    private Map<String, Object> request(String standCode) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("standCode", standCode);
        body.put("companyName", "  Prova Giochi Srl ");
        body.put("vatNumber", "it 000 000 00999");
        body.put("categoryId", Fixtures.owner().queryForObject(
                "SELECT category_id FROM core.exhibitor_category WHERE name = 'Categoria di prova'", Integer.class));
        body.put("city", "Milano");
        body.put("contactName", "Persona Inventata");
        body.put("email", "referente@esempio.test");
        body.put("privacyAccepted", true);
        return body;
    }

    private ResultActions send(Map<String, Object> body) throws Exception {
        return mvc.perform(post("/public/stand-requests").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)));
    }

    private static int requests() {
        return Fixtures.owner().queryForObject("SELECT count(*) FROM core.stand_request", Integer.class);
    }

    @Test
    void il_catalogo_mostra_gli_stand_liberi_con_il_prezzo_del_preventivo() throws Exception {
        String angolo = code(Fixtures.newStand(2098, "P1", "40", "ANGOLO"));
        String linea = code(Fixtures.newStand(2098, "P2", "10", "LINEA"));
        String senzaPrezzo = code(Fixtures.newStand(2098, "P3", "8", "LINEA"));

        JsonNode catalog = catalog();

        assertThat(catalog.get("editionYear").asInt()).isEqualTo(2098);
        assertThat(stand(catalog, angolo).get("indicativePrice").decimalValue()).isEqualByComparingTo("4400");
        assertThat(stand(catalog, linea).get("indicativePrice").decimalValue()).isEqualByComparingTo("800");
        assertThat(stand(catalog, senzaPrezzo).get("indicativePrice").isNull()).isTrue();
        assertThat(stand(catalog, angolo).get("pavilionCode").asText()).isEqualTo("P1");
        assertThat(catalog.get("pavilions").get(0).get("pricePerSqm").decimalValue()).isEqualByComparingTo("100");
        assertThat(catalog.get("pavilions").get(2).get("pricePerSqm").isNull()).isTrue();
        assertThat(catalog.get("categories").size()).isPositive();
    }

    @Test
    void il_catalogo_non_contiene_stand_occupati_ne_dati_di_espositori() throws Exception {
        int venduto = Fixtures.newStand(2098, "P1", "12", "LINEA");
        Fixtures.owner().update(
                "UPDATE core.stand_edition SET commercial_status = 'SOLD' WHERE stand_edition_id = ?", venduto);

        JsonNode catalog = catalog();

        assertThat(stand(catalog, code(venduto))).isNull();
        assertThat(catalog.toString()).doesNotContain("Alfa Srl", "ESP901", "IT00000000901");
    }

    @Test
    void una_richiesta_valida_viene_salvata_e_risponde_solo_il_numero() throws Exception {
        int standEditionId = Fixtures.newStand(2098, "P1", "20", "LINEA");

        String answer = send(request(code(standEditionId))).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode node = json.readTree(answer);
        assertThat(node.size()).isEqualTo(1);
        String number = node.get("requestNumber").asText();
        assertThat(number).matches("RIC-\\d{8}");
        Map<String, Object> saved = Fixtures.owner().queryForMap(
                "SELECT * FROM core.stand_request WHERE request_number = ?", number);
        assertThat(saved.get("company_name")).isEqualTo("Prova Giochi Srl");
        assertThat(saved.get("vat_number")).isEqualTo("IT00000000999");
        assertThat(saved.get("stand_edition_id")).isEqualTo(standEditionId);
        assertThat(Fixtures.owner().queryForObject(
                "SELECT commercial_status FROM core.stand_edition WHERE stand_edition_id = ?",
                String.class, standEditionId)).isEqualTo("AVAILABLE");
    }

    @Test
    void una_partita_iva_gia_in_anagrafica_risponde_come_le_altre() throws Exception {
        Map<String, Object> body = request(code(Fixtures.newStand(2098, "P1", "20", "LINEA")));
        body.put("vatNumber", "IT00000000901");

        send(body).andExpect(status().isCreated()).andExpect(jsonPath("$.requestNumber").exists());
    }

    @Test
    void i_campi_non_validi_sono_segnalati_e_non_si_salva_nulla() throws Exception {
        String standCode = code(Fixtures.newStand(2098, "P1", "20", "LINEA"));
        List<Map.Entry<String, Object>> cases = new ArrayList<>(List.of(
                Map.entry("companyName", "   "),
                Map.entry("companyName", "Nome\u0000Rotto"),
                Map.entry("companyName", "x".repeat(201)),
                Map.entry("vatNumber", "123"),
                Map.entry("categoryId", 30000),
                Map.entry("city", ""),
                Map.entry("contactName", "A\nB"),
                Map.entry("email", "senza-chiocciola"),
                Map.entry("privacyAccepted", false)));
        int before = requests();

        for (Map.Entry<String, Object> wrong : cases) {
            Map<String, Object> body = request(standCode);
            body.put(wrong.getKey(), wrong.getValue());
            send(body).andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                    .andExpect(jsonPath("$.errors[0].field").value(wrong.getKey()));
        }
        send(Map.of()).andExpect(status().isUnprocessableEntity());
        assertThat(requests()).isEqualTo(before);
    }

    @Test
    void uno_stand_venduto_o_inesistente_e_rifiutato() throws Exception {
        int venduto = Fixtures.newStand(2098, "P1", "12", "LINEA");
        Fixtures.owner().update(
                "UPDATE core.stand_edition SET commercial_status = 'SOLD' WHERE stand_edition_id = ?", venduto);
        int before = requests();

        for (String standCode : List.of(code(venduto), "P9-Z99", "abc\u0000")) {
            send(request(standCode)).andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("STAND_NOT_SELLABLE"));
        }
        assertThat(requests()).isEqualTo(before);
    }

    @Test
    void senza_token_si_aprono_solo_i_due_indirizzi_pubblici() throws Exception {
        mvc.perform(get("/public/stand-requests")).andExpect(status().isUnauthorized());
        mvc.perform(post("/public/stands")).andExpect(status().isUnauthorized());
        mvc.perform(get("/public/altro")).andExpect(status().isUnauthorized());
        mvc.perform(get("/editions")).andExpect(status().isUnauthorized());
    }
}
