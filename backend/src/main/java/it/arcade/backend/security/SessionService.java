package it.arcade.backend.security;

import it.arcade.backend.db.ScopedDb;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;

/** Sessioni sul server: un token vale solo finche' la sua sessione e' attiva. */
@Service
public class SessionService {

    private final ScopedDb db;
    private final int idleMinutes;

    public SessionService(ScopedDb db, JwtProperties properties) {
        this.db = db;
        this.idleMinutes = Math.toIntExact(properties.idleMinutes());
    }

    public void open(UUID id, String subject, Instant expiresAt) {
        db.writeSessions(jdbc -> jdbc.sql("""
                        INSERT INTO core.app_session (session_id, subject, expires_at)
                        VALUES (:id, :subject, :expires)
                        """)
                .param("id", id)
                .param("subject", subject)
                .param("expires", Timestamp.from(expiresAt))
                .update());
    }

    /**
     * Vero se la sessione del token e' attiva, e in quel caso ne aggiorna l'ultima attivita'. Un solo UPDATE:
     * una richiesta in corso non puo' riattivare una sessione appena revocata.
     */
    public boolean touch(Jwt jwt) {
        UUID id = sessionId(jwt.getId());
        if (id == null || jwt.getSubject() == null) {
            return false;
        }
        return db.writeSessions(jdbc -> jdbc.sql("""
                        UPDATE core.app_session SET last_seen_at = now()
                         WHERE session_id = :id AND subject = :subject
                           AND revoked_at IS NULL AND expires_at > now()
                           AND last_seen_at > now() - make_interval(mins => :idle)
                        """)
                .param("id", id)
                .param("subject", jwt.getSubject())
                .param("idle", idleMinutes)
                .update()) == 1;
    }

    public void revokeAll(String subject) {
        db.writeSessions(jdbc -> jdbc.sql(
                        "UPDATE core.app_session SET revoked_at = now() WHERE subject = :subject AND revoked_at IS NULL")
                .param("subject", subject)
                .update());
    }

    private static UUID sessionId(String value) {
        if (value == null) {
            return null;
        }
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
