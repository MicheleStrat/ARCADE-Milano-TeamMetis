-- =====================================================================
-- ARCADE Milano - V17 (team BAD): ore nella mappa di "Tutta la fiera" (B-91)
--
-- COSA CAMBIA
--   Solo la vista live.v_fair_map_stand della V16. Prima persone_ore era vuoto (la Mappa3D
--   nascondeva la barra delle ore). Ora ogni fascia oraria e' la SOMMA della stessa fascia
--   su tutti i giorni di fiera dell'edizione (es. 11-12 = 11-12 del giorno 1 + giorno 2 + giorno 3),
--   fino al cutoff di ogni giorno. ora_inizio = prima fascia con persone (stessa per tutti gli stand).
--   Il totale "persone" per stand non cambia.
-- COME: CREATE OR REPLACE VIEW con le stesse colonne, stesso ordine e stessi tipi:
--   live.refresh e le tabelle copia della V14 non cambiano.
-- NON CAMBIA: nessuna tabella, nessun dato, nessuna modifica all'app o al componente.
-- RIPETIBILE. PREREQUISITO: V16.
-- PER TORNARE INDIETRO: rieseguire la V16 (rimette persone_ore vuoto).
-- Dopo il COMMIT: nella Live scegliere "Tutta la fiera AAAA" e premere Aggiorna.
-- SOLO CARATTERI ASCII NEL CODICE.
-- =====================================================================

BEGIN;

CREATE OR REPLACE VIEW live.v_fair_map_stand
WITH (security_invoker = true) AS
WITH base AS (
    SELECT f.day_key, m.padiglione, m.padiglione_nome, m.codice, m.mq, m.posizione, m.stato,
           m.espositore, m.fonte, m.ora_inizio, m.persone, m.persone_ore
    FROM live.v_fair f
    JOIN live.v_day d       ON d.edition_id = f.edition_id
    JOIN live.v_map_stand m ON m.day_key = d.day_key
), ore AS (
    -- ogni giorno: persone_ore "a,b,c" parte da ora_inizio; si sommano le stesse ore tra i giorni
    SELECT b.day_key, b.codice, b.ora_inizio + x.ord::int - 1 AS ora, sum(x.v::int) AS n
    FROM base b
    CROSS JOIN LATERAL unnest(string_to_array(nullif(b.persone_ore, ''), ',')) WITH ORDINALITY AS x(v, ord)
    GROUP BY b.day_key, b.codice, b.ora_inizio + x.ord::int - 1
), lim AS (
    -- stesse fasce per tutti gli stand dell'edizione: dalla prima all'ultima ora con persone
    SELECT day_key, min(ora) AS h0, max(ora) AS h1
    FROM ore
    WHERE n > 0
    GROUP BY day_key
), agg AS (
    SELECT day_key, padiglione, padiglione_nome, codice, mq, posizione, stato, espositore,
           CASE WHEN bool_and(fonte = 'SENSORI') THEN 'SENSORI' ELSE 'SCANSIONI' END AS fonte,
           min(ora_inizio)     AS ora_inizio,
           sum(persone)::int   AS persone
    FROM base
    GROUP BY day_key, padiglione, padiglione_nome, codice, mq, posizione, stato, espositore
)
SELECT a.day_key, a.padiglione, a.padiglione_nome, a.codice, a.mq, a.posizione, a.stato, a.espositore,
       a.fonte,
       coalesce(l.h0, a.ora_inizio) AS ora_inizio,
       a.persone,
       coalesce((SELECT string_agg(coalesce(o.n, 0)::text, ',' ORDER BY h.h)
                 FROM generate_series(l.h0, l.h1) h(h)
                 LEFT JOIN ore o ON o.day_key = a.day_key AND o.codice = a.codice AND o.ora = h.h), '')::text AS persone_ore
FROM agg a
LEFT JOIN lim l ON l.day_key = a.day_key;

GRANT SELECT ON live.v_fair_map_stand TO arcade_app, arcade_bi;

-- Controllo (atteso: per ogni edizione, somma delle ore = persone; ore_valorizzate > 0 dove ci sono dati)
SELECT day_key,
       sum(persone) AS persone,
       sum((SELECT coalesce(sum(v::int), 0) FROM unnest(string_to_array(nullif(persone_ore, ''), ',')) v)) AS somma_ore,
       count(*) FILTER (WHERE persone_ore <> '') AS stand_con_ore,
       min(ora_inizio) AS prima_ora
FROM live.v_fair_map_stand
GROUP BY day_key
ORDER BY day_key;

-- Se persone = somma_ore per ogni riga: COMMIT;   altrimenti: ROLLBACK;
