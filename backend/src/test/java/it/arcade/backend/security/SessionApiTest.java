package it.arcade.backend.security;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import it.arcade.backend.support.ApiTest;
import it.arcade.backend.support.PostgresSupport;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.ResultActions;

class SessionApiTest extends ApiTest {

    @MockitoSpyBean SessionService sessions;

    private String token(String utente) {
        return jwt.issueClaims(utente, List.of("ADMIN"), null, Duration.ofMinutes(60));
    }

    private ResultActions me(String token) throws Exception {
        return mvc.perform(get("/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    }

    private static String utenteNuovo() {
        return "sessione-" + UUID.randomUUID();
    }

    private static void modifica(String assegnazione, String utente) {
        PostgresSupport.owner().update(
                "UPDATE core.app_session SET " + assegnazione + " WHERE subject = ?", utente);
    }

    /** Firma valida, ma senza passare dal servizio: nessuna riga nella tabella. */
    private static String firmatoSenzaSessione(String jti) {
        var key = new SecretKeySpec(
                "chiave-di-prova-chiave-di-prova-0123456789".getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        var claims = JwtClaimsSet.builder().subject("fantasma").issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(600)).claim("roles", List.of("ADMIN"));
        if (jti != null) {
            claims.id(jti);
        }
        return new NimbusJwtEncoder(new ImmutableSecret<>(key)).encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims.build())).getTokenValue();
    }

    @Test
    void un_token_emesso_dal_servizio_funziona() throws Exception {
        me(token(utenteNuovo())).andExpect(status().isOk());
    }

    @Test
    void un_token_firmato_senza_sessione_e_rifiutato() throws Exception {
        me(firmatoSenzaSessione(UUID.randomUUID().toString()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void un_token_senza_jti_o_con_jti_non_valido_e_rifiutato() throws Exception {
        me(firmatoSenzaSessione(null)).andExpect(status().isUnauthorized());
        me(firmatoSenzaSessione("non-un-uuid")).andExpect(status().isUnauthorized());
    }

    @Test
    void una_sessione_revocata_scaduta_o_inattiva_e_rifiutata() throws Exception {
        for (String assegnazione : List.of(
                "revoked_at = now()",
                "expires_at = now() - interval '1 second'",
                "last_seen_at = now() - interval '16 minutes'")) {
            String utente = utenteNuovo();
            String token = token(utente);
            modifica(assegnazione, utente);
            me(token).andExpect(status().isUnauthorized());
        }
    }

    @Test
    void una_richiesta_valida_aggiorna_l_ultima_attivita() throws Exception {
        String utente = utenteNuovo();
        String token = token(utente);
        modifica("last_seen_at = now() - interval '10 minutes'", utente);

        me(token).andExpect(status().isOk());

        Boolean recente = PostgresSupport.owner().queryForObject(
                "SELECT last_seen_at > now() - interval '1 minute' FROM core.app_session WHERE subject = ?",
                Boolean.class, utente);
        org.assertj.core.api.Assertions.assertThat(recente).isTrue();
    }

    @Test
    void se_la_verifica_fallisce_risponde_503_senza_dati() throws Exception {
        String token = token(utenteNuovo());
        doThrow(new DataAccessResourceFailureException("database spento"))
                .when(sessions).touch(any(Jwt.class));

        me(token)
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("SESSION_CHECK_UNAVAILABLE"))
                .andExpect(jsonPath("$.username").doesNotExist());
    }
}
