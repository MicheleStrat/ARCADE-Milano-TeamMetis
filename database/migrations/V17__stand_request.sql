-- Richieste di stand dal sito pubblico. Ripetibile: Docker la esegue su un volume nuovo e Flyway puo' rieseguirla.
-- La richiesta NON blocca lo stand e non crea espositori, preventivi o utenti.
CREATE TABLE IF NOT EXISTS core.stand_request (
    request_id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_number   text GENERATED ALWAYS AS ('RIC-' || lpad(request_id::text, 8, '0')) STORED,
    edition_id       smallint NOT NULL,
    stand_edition_id integer  NOT NULL,
    company_name     text     NOT NULL CHECK (length(company_name) BETWEEN 1 AND 200),
    vat_number       text     NOT NULL CHECK (vat_number ~ '^[0-9A-Z]{8,14}$'),
    category_id      smallint NOT NULL REFERENCES core.exhibitor_category,
    city             text     NOT NULL CHECK (length(city) BETWEEN 1 AND 100),
    contact_name     text     NOT NULL CHECK (length(contact_name) BETWEEN 1 AND 100),
    email            text     NOT NULL CHECK (length(email) <= 200),
    created_at       timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (stand_edition_id, edition_id) REFERENCES core.stand_edition (stand_edition_id, edition_id)
);

-- Ruolo del sito senza accesso: legge il catalogo e inserisce richieste, nient'altro.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'arcade_public') THEN
    CREATE ROLE arcade_public NOLOGIN;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'arcade_backend') THEN
    GRANT arcade_public TO arcade_backend;
  END IF;
END $$;

-- I permessi predefiniti dello schema core vanno tolti; lo staff (e quindi il BAD) puo' solo leggere.
REVOKE ALL ON core.stand_request FROM PUBLIC, arcade_app, arcade_portal, arcade_etl, arcade_bi;
GRANT SELECT ON core.stand_request TO arcade_app;

GRANT USAGE ON SCHEMA core TO arcade_public;
GRANT SELECT ON core.edition, core.pavilion, core.stand, core.stand_edition, core.price_list, core.price_item,
                core.exhibitor_category TO arcade_public;
GRANT INSERT ON core.stand_request TO arcade_public;
GRANT SELECT (request_number) ON core.stand_request TO arcade_public;
