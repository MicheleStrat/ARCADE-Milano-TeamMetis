package it.arcade.backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import it.arcade.backend.support.ApiTest;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.ResultActions;

@ActiveProfiles("dev")
class LogoutApiTest extends ApiTest {

    @Autowired ObjectMapper json;

    private String accesso(String nome, int espositore) throws Exception {
        String risposta = mvc.perform(post("/dev/token").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "username", nome, "roles", List.of("EXHIBITOR"), "exhibitorId", espositore))))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(risposta).get("accessToken").asText();
    }

    private ResultActions chiama(String percorso, String token) throws Exception {
        return mvc.perform(get(percorso).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    private ResultActions logout(String token) throws Exception {
        return mvc.perform(post("/auth/logout").header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    @Test
    void dopo_il_logout_il_vecchio_token_e_rifiutato() throws Exception {
        String token = accesso("primo", exhibitorId("ESP901"));
        chiama("/portal/me", token).andExpect(status().isOk());

        logout(token).andExpect(status().isNoContent());

        chiama("/me", token).andExpect(status().isUnauthorized());
        chiama("/portal/me", token).andExpect(status().isUnauthorized());
    }

    @Test
    void il_logout_chiude_anche_le_altre_sessioni_dello_stesso_espositore() throws Exception {
        int alfa = exhibitorId("ESP901");
        String uno = accesso("un-nome", alfa);
        String due = accesso("un-altro-nome", alfa);

        logout(uno).andExpect(status().isNoContent());

        chiama("/portal/me", due).andExpect(status().isUnauthorized());
    }

    @Test
    void il_logout_non_tocca_gli_altri_utenti() throws Exception {
        String alfa = accesso("a", exhibitorId("ESP901"));
        String beta = accesso("b", exhibitorId("ESP902"));

        logout(alfa).andExpect(status().isNoContent());

        chiama("/portal/me", beta).andExpect(status().isOk());
    }

    @Test
    void lo_stesso_espositore_ha_sempre_lo_stesso_utente() throws Exception {
        int alfa = exhibitorId("ESP901");
        for (String nome : List.of("pippo", "pluto")) {
            chiama("/me", accesso(nome, alfa))
                    .andExpect(status().isOk())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                            .jsonPath("$.username").value("espositore-" + alfa));
        }
    }

    @Test
    void il_logout_senza_token_o_ripetuto_risponde_401() throws Exception {
        mvc.perform(post("/auth/logout")).andExpect(status().isUnauthorized());
        String token = jwt.issueClaims("logout-" + UUID.randomUUID(), List.of("ADMIN"), null, Duration.ofMinutes(5));
        logout(token).andExpect(status().isNoContent());
        logout(token).andExpect(status().isUnauthorized());
    }

    @Test
    void il_logout_ignora_un_utente_passato_dal_client() throws Exception {
        String vittima = "vittima-" + UUID.randomUUID();
        String tokenVittima = jwt.issueClaims(vittima, List.of("ADMIN"), null, Duration.ofMinutes(5));
        String altro = jwt.issueClaims("altro-" + UUID.randomUUID(), List.of("ADMIN"), null, Duration.ofMinutes(5));

        mvc.perform(post("/auth/logout?subject=" + vittima)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + altro)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"subject\":\"" + vittima + "\"}"))
                .andExpect(status().isNoContent());

        assertThat(chiama("/me", tokenVittima).andReturn().getResponse().getStatus()).isEqualTo(200);
    }
}
