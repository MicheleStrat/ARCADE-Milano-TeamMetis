package it.arcade.backend.db;

import static org.assertj.core.api.Assertions.assertThat;

import it.arcade.backend.support.ApiTest;
import it.arcade.backend.support.PostgresSupport;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class StandRequestSchemaTest extends ApiTest {

    private final JdbcTemplate owner = PostgresSupport.owner();

    private boolean puo(String ruolo, String tabella, String permesso) {
        return owner.queryForObject("SELECT has_table_privilege(?, ?, ?)", Boolean.class, ruolo, tabella, permesso);
    }

    @Test
    void il_ruolo_pubblico_inserisce_ma_non_rilegge_le_richieste() {
        assertThat(puo("arcade_public", "core.stand_request", "INSERT")).isTrue();
        for (String permesso : List.of("SELECT", "UPDATE", "DELETE")) {
            assertThat(puo("arcade_public", "core.stand_request", permesso)).as(permesso).isFalse();
        }
        assertThat(owner.queryForObject(
                "SELECT has_column_privilege('arcade_public', 'core.stand_request', 'request_number', 'SELECT')",
                Boolean.class)).isTrue();
        assertThat(owner.queryForObject(
                "SELECT has_column_privilege('arcade_public', 'core.stand_request', 'email', 'SELECT')",
                Boolean.class)).isFalse();
    }

    @Test
    void il_ruolo_pubblico_non_vede_i_dati_riservati() {
        for (String tabella : List.of("core.exhibitor", "core.exhibitor_contact", "core.contract", "core.payment",
                "core.quote", "core.app_user", "core.app_session")) {
            assertThat(puo("arcade_public", tabella, "SELECT")).as(tabella).isFalse();
        }
        assertThat(puo("arcade_public", "core.stand_edition", "UPDATE")).isFalse();
    }

    @Test
    void lo_staff_puo_solo_leggere_le_richieste() {
        assertThat(puo("arcade_app", "core.stand_request", "SELECT")).isTrue();
        for (String permesso : List.of("INSERT", "UPDATE", "DELETE")) {
            assertThat(puo("arcade_app", "core.stand_request", permesso)).as(permesso).isFalse();
        }
        for (String ruolo : List.of("arcade_portal", "arcade_etl", "arcade_bi")) {
            assertThat(puo(ruolo, "core.stand_request", "SELECT")).as(ruolo).isFalse();
        }
    }

    @Test
    void la_migrazione_si_puo_rieseguire() throws Exception {
        String sql = Files.readString(Path.of("../database/migrations/V17__stand_request.sql"));
        owner.execute(sql);
        owner.execute(sql);
    }
}
