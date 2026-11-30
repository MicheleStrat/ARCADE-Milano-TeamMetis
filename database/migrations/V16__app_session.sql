-- Sessioni dei token emessi dal backend: permettono la revoca (logout). Il token NON viene salvato.
-- Ripetibile: Docker la esegue su un volume nuovo e Flyway puo' rieseguirla.
CREATE TABLE IF NOT EXISTS core.app_session (
    session_id    uuid        PRIMARY KEY,
    subject       text        NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    last_seen_at  timestamptz NOT NULL DEFAULT now(),
    expires_at    timestamptz NOT NULL,
    revoked_at    timestamptz
);

CREATE INDEX IF NOT EXISTS ix_app_session_subject_active
    ON core.app_session (subject) WHERE revoked_at IS NULL;

-- Ruolo dedicato: SOLO il backend gestisce le sessioni. Non si usa arcade_app perche' ne fanno parte
-- anche altri account (per il BAD, arcade_powerapp), che potrebbero riattivare una sessione revocata.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'arcade_session') THEN
    CREATE ROLE arcade_session NOLOGIN;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'arcade_backend') THEN
    GRANT arcade_session TO arcade_backend;
  END IF;
END $$;

-- I permessi predefiniti dello schema core darebbero accesso ad arcade_app e ETL: vanno tolti.
REVOKE ALL ON core.app_session FROM PUBLIC, arcade_app, arcade_portal, arcade_etl, arcade_bi;
GRANT USAGE ON SCHEMA core TO arcade_session;
GRANT SELECT, INSERT, UPDATE ON core.app_session TO arcade_session;
