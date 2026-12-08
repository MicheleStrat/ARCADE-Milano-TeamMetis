-- =====================================================================
-- ARCADE Milano - V16 (team BAD): "Tutta la fiera" nella schermata Live (B-88)
--
-- COSA AGGIUNGE
--   Per ogni edizione con almeno un giorno di fiera gia' iniziato, una voce in piu'
--   nel menu Giorno della Live: "Tutta la fiera AAAA", con chiave day_key = anno*10000 + 9999
--   (es. 20259999: nell'elenco ordinato per day_key decrescente sta sopra i giorni della sua edizione)
--   e day_number = 0 (cosi' l'app la riconosce).
--   - Mappa: persone allo stand SOMMATE su tutti i giorni (stessa fonte della V13), persone_ore
--     vuoto: la Mappa3D nasconde da sola la barra delle ore.
--   - Card (stesse colonne di t_day_kpi, significato diverso per questa riga):
--       biglietti_venduti  = biglietti dell'edizione (giornalieri + abbonamenti)
--       biglietti_validati = biglietti distinti con almeno un ingresso OK nei giorni di fiera
--       presenza_stima     = INGRESSI TOTALI: ingressi OK senza i rientri, sommati sui giorni
--       ingressi_ultima_ora= PERSONE AGLI STAND: somma della mappa
--       picco_stima / picco_alle = il picco stimato piu' alto tra i giorni, con "GG/MM HH:MI"
--       aggiornato_alle    = "GG/MM HH:MI" dell'ultimo istante contato
--   - Padiglioni: presenza_stima = ingressi totali (senza rientri) dai varchi del padiglione.
--   - Ultimi passaggi: nessuna riga (hanno senso solo per un giorno).
--
-- COME: viste nuove live.v_fair* + live.refresh(int) riscritta (stesso comportamento per i giorni,
--   in piu' le righe "tutta la fiera"). Tabelle copia della V14 invariate (nessuna colonna nuova).
-- NON CAMBIA: nessuna tabella del core, nessun dato. RIPETIBILE. PREREQUISITI: V11-V14.
-- PER TORNARE INDIETRO: rieseguire la V14 (ricrea tabelle copia e funzione) e poi
--   DROP VIEW live.v_fair_map_stand, live.v_fair_pavilion, live.v_fair_kpi, live.v_fair;
-- SOLO CARATTERI ASCII NEL CODICE.
-- =====================================================================

BEGIN;

-- Una riga per edizione con i suoi giorni di fiera gia' iniziati (da live.v_day).
CREATE OR REPLACE VIEW live.v_fair
WITH (security_invoker = true) AS
SELECT d.edition_id,
       d.year,
       (d.year * 10000 + 9999)::int AS day_key,
       min(d.day_date)              AS first_day,
       max(d.day_date)              AS last_day,
       count(*)::int                AS giorni,
       bool_or(d.is_today)          AS in_corso,
       max(d.cutoff)                AS cutoff,
       min(d.timezone)              AS timezone
FROM live.v_day d
GROUP BY d.edition_id, d.year;

-- Mappa: somma per stand dei giorni dell'edizione, senza ore.
CREATE OR REPLACE VIEW live.v_fair_map_stand
WITH (security_invoker = true) AS
SELECT f.day_key, m.padiglione, m.padiglione_nome, m.codice, m.mq, m.posizione, m.stato, m.espositore,
       CASE WHEN bool_and(m.fonte = 'SENSORI') THEN 'SENSORI' ELSE 'SCANSIONI' END AS fonte,
       min(m.ora_inizio)       AS ora_inizio,
       sum(m.persone)::int     AS persone,
       ''::text                AS persone_ore
FROM live.v_fair f
JOIN live.v_day d       ON d.edition_id = f.edition_id
JOIN live.v_map_stand m ON m.day_key = d.day_key
GROUP BY f.day_key, m.padiglione, m.padiglione_nome, m.codice, m.mq, m.posizione, m.stato, m.espositore;

-- Ingressi totali per padiglione (ingressi OK senza rientri, tutti i giorni).
CREATE OR REPLACE VIEW live.v_fair_pavilion
WITH (security_invoker = true) AS
SELECT f.day_key, p.pavilion_id, p.code, p.name, coalesce(x.n, 0) AS presenza_stima
FROM live.v_fair f
CROSS JOIN core.pavilion p
LEFT JOIN LATERAL (
    SELECT count(*)::int AS n
    FROM live.v_reading r
    JOIN live.v_day d ON d.day_key = r.day_key AND d.edition_id = f.edition_id
    WHERE r.pavilion_id = p.pavilion_id AND r.esito = 'OK'
) x ON true;

-- Card della fiera (persone agli stand: la calcola live.refresh dalla mappa gia' copiata).
CREATE OR REPLACE VIEW live.v_fair_kpi
WITH (security_invoker = true) AS
SELECT f.day_key, f.edition_id, f.year,
       f.first_day                                                   AS day_date,
       0::smallint                                                   AS day_number,
       false                                                         AS is_today,
       to_char(f.cutoff AT TIME ZONE f.timezone, 'DD/MM HH24:MI')    AS aggiornato_alle,
       (SELECT count(*) FROM core.ticket t WHERE t.edition_id = f.edition_id)::int AS biglietti_venduti,
       (SELECT count(DISTINCT gr.ticket_id)
          FROM live.v_day d
          JOIN core.gate_reading gr
            ON gr.edition_id = d.edition_id AND gr.result = 'OK' AND gr.ticket_id IS NOT NULL
           AND gr.read_at >= d.day_start AND gr.read_at < d.day_end AND gr.read_at <= d.cutoff
         WHERE d.edition_id = f.edition_id)::int                      AS biglietti_validati,
       (SELECT count(*)
          FROM live.v_reading r
          JOIN live.v_day d ON d.day_key = r.day_key AND d.edition_id = f.edition_id
         WHERE r.esito = 'OK')::int                                   AS presenza_stima,
       NULL::int                                                     AS ingressi_ultima_ora,
       pk.picco_stima,
       pk.picco_alle
FROM live.v_fair f
LEFT JOIN LATERAL (
    SELECT k.picco_stima, to_char(k.day_date, 'DD/MM') || ' ' || k.picco_alle AS picco_alle
    FROM live.v_day_kpi k
    WHERE k.edition_id = f.edition_id AND k.picco_stima IS NOT NULL
    ORDER BY k.picco_stima DESC, k.day_date
    LIMIT 1
) pk ON true;

-- Ricalcolo delle copie: come la V14 per i giorni, in piu' le righe "tutta la fiera".
CREATE OR REPLACE FUNCTION live.refresh(p_day integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('live.refresh'));

    DELETE FROM live.t_day;
    INSERT INTO live.t_day (day_key, edition_id, year, day_date, day_number, is_today, etichetta)
    SELECT day_key, edition_id, year, day_date, day_number, is_today,
           CASE WHEN is_today THEN 'Oggi ' ELSE '' END
           || to_char(day_date, 'DD/MM/YYYY') || ' - giorno ' || day_number
    FROM live.v_day
    UNION ALL
    SELECT day_key, edition_id, year, first_day, 0, false,
           'Tutta la fiera ' || year || CASE WHEN in_corso THEN ' (fino a ora)' ELSE '' END
    FROM live.v_fair;

    IF p_day > 0 THEN
        DELETE FROM live.t_day_kpi       WHERE day_key = p_day;
        DELETE FROM live.t_day_pavilion  WHERE day_key = p_day;
        DELETE FROM live.t_last_readings WHERE day_key = p_day;
        DELETE FROM live.t_map_stand     WHERE day_key = p_day;

        IF p_day % 10000 = 9999 THEN
            -- tutta la fiera
            INSERT INTO live.t_map_stand
            SELECT day_key, padiglione, padiglione_nome, codice, mq, posizione, stato, espositore,
                   fonte, ora_inizio, persone, persone_ore
            FROM live.v_fair_map_stand WHERE day_key = p_day;

            INSERT INTO live.t_day_kpi
            SELECT day_key, edition_id, year, day_date, day_number, is_today, aggiornato_alle,
                   biglietti_venduti, biglietti_validati, presenza_stima,
                   (SELECT coalesce(sum(m.persone), 0)::int FROM live.t_map_stand m WHERE m.day_key = p_day),
                   picco_stima, picco_alle
            FROM live.v_fair_kpi WHERE day_key = p_day;

            INSERT INTO live.t_day_pavilion
            SELECT day_key, pavilion_id, code, name, presenza_stima
            FROM live.v_fair_pavilion WHERE day_key = p_day;
        ELSE
            INSERT INTO live.t_day_kpi
            SELECT day_key, edition_id, year, day_date, day_number, is_today, aggiornato_alle,
                   biglietti_venduti, biglietti_validati, presenza_stima, ingressi_ultima_ora,
                   picco_stima, picco_alle
            FROM live.v_day_kpi WHERE day_key = p_day;

            INSERT INTO live.t_day_pavilion
            SELECT day_key, pavilion_id, code, name, presenza_stima
            FROM live.v_day_pavilion WHERE day_key = p_day;

            INSERT INTO live.t_last_readings
            SELECT day_key, reading_id, read_at, ora, gate_name, ticket_code, esito
            FROM live.v_last_readings WHERE day_key = p_day;

            INSERT INTO live.t_map_stand
            SELECT day_key, padiglione, padiglione_nome, codice, mq, posizione, stato, espositore,
                   fonte, ora_inizio, persone, persone_ore
            FROM live.v_map_stand WHERE day_key = p_day;
        END IF;
    END IF;
END;
$$;
REVOKE ALL ON FUNCTION live.refresh(integer) FROM PUBLIC;

-- Una riga di richiesta "tutta la fiera" per ogni edizione con giorni di fiera.
INSERT INTO live.refresh_request (day_key)
SELECT DISTINCT e.year * 10000 + 9999
FROM core.edition_day d JOIN core.edition e ON e.edition_id = d.edition_id
ON CONFLICT (day_key) DO NOTHING;

GRANT SELECT ON live.v_fair, live.v_fair_map_stand, live.v_fair_pavilion, live.v_fair_kpi
    TO arcade_app, arcade_bi;

-- Elenco dei giorni aggiornato subito.
SELECT live.refresh(0);

COMMIT;

-- Controllo (facoltativo, dopo il COMMIT): voci del menu e prova sul 2025.
-- SELECT day_key, etichetta FROM live.t_day ORDER BY day_key DESC;
-- UPDATE live.refresh_request SET richieste = richieste + 1 WHERE day_key = 20259999;
-- SELECT * FROM live.t_day_kpi WHERE day_key = 20259999;
-- SELECT code, presenza_stima FROM live.t_day_pavilion WHERE day_key = 20259999 ORDER BY code;
-- SELECT count(*) AS stand, sum(persone) AS persone FROM live.t_map_stand WHERE day_key = 20259999;
