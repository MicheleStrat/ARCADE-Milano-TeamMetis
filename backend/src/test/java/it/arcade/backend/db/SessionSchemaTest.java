package it.arcade.backend.db;

import static org.assertj.core.api.Assertions.assertThat;

import it.arcade.backend.support.ApiTest;
import it.arcade.backend.support.PostgresSupport;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class SessionSchemaTest extends ApiTest {

    private final JdbcTemplate owner = PostgresSupport.owner();

    private boolean puo(String ruolo, String permesso) {
        return owner.queryForObject("SELECT has_table_privilege(?, 'core.app_session', ?)",
                Boolean.class, ruolo, permesso);
    }

    @Test
    void la_tabella_non_contiene_il_token() {
        List<String> colonne = owner.queryForList("""
                SELECT column_name FROM information_schema.columns
                 WHERE table_schema = 'core' AND table_name = 'app_session'""", String.class);
        assertThat(colonne).containsExactlyInAnyOrder(
                "session_id", "subject", "created_at", "last_seen_at", "expires_at", "revoked_at");
    }

    @Test
    void gli_altri_ruoli_non_hanno_permessi() {
        for (String ruolo : List.of("arcade_app", "arcade_portal", "arcade_etl", "arcade_bi")) {
            for (String permesso : List.of("SELECT", "INSERT", "UPDATE", "DELETE")) {
                assertThat(puo(ruolo, permesso)).as(ruolo + " " + permesso).isFalse();
            }
        }
    }

    @Test
    void il_ruolo_delle_sessioni_non_puo_cancellarle() {
        assertThat(puo("arcade_session", "SELECT")).isTrue();
        assertThat(puo("arcade_session", "INSERT")).isTrue();
        assertThat(puo("arcade_session", "UPDATE")).isTrue();
        assertThat(puo("arcade_session", "DELETE")).isFalse();
    }

    @Test
    void un_account_che_fa_parte_di_arcade_app_non_tocca_le_sessioni() {
        // Come arcade_powerapp del BAD.
        owner.execute("DROP ROLE IF EXISTS prova_powerapp");
        owner.execute("CREATE ROLE prova_powerapp NOLOGIN IN ROLE arcade_app");
        try {
            for (String permesso : List.of("SELECT", "INSERT", "UPDATE", "DELETE")) {
                assertThat(puo("prova_powerapp", permesso)).as(permesso).isFalse();
            }
        } finally {
            owner.execute("DROP ROLE prova_powerapp");
        }
    }

    @Test
    void il_ruolo_delle_sessioni_e_solo_del_backend() {
        List<String> membri = owner.queryForList("""
                SELECT m.rolname FROM pg_auth_members a
                  JOIN pg_roles r ON r.oid = a.roleid
                  JOIN pg_roles m ON m.oid = a.member
                 WHERE r.rolname = 'arcade_session' AND NOT m.rolsuper AND NOT m.rolcreaterole""", String.class);
        assertThat(membri).containsExactly("arcade_backend");
    }

    @Test
    void la_migrazione_si_puo_rieseguire() throws Exception {
        String sql = Files.readString(Path.of("../database/migrations/V16__app_session.sql"));
        owner.execute(sql);
        owner.execute(sql);
    }
}
