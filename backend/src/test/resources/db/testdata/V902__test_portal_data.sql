-- SOLO PER I TEST: tre espositori per il portale. ESP913 non ha nessun dato.
INSERT INTO core.exhibitor (exhibitor_code, legal_name, legal_name_norm, vat_number, category_id)
SELECT v.code, v.legal_name, upper(v.legal_name), v.vat, c.category_id
FROM (VALUES ('ESP911', 'Gamma Srl', 'IT00000000911'),
             ('ESP912', 'Delta Srl', 'IT00000000912'),
             ('ESP913', 'Vuoto Srl', 'IT00000000913')) AS v(code, legal_name, vat)
CROSS JOIN core.exhibitor_category c
WHERE c.name = 'Categoria di prova';

INSERT INTO core.stand (stand_code, pavilion_id, sqm, position_type, first_edition_id)
SELECT v.code, p.pavilion_id, v.sqm, 'LINEA', e.edition_id
FROM (VALUES ('P3-Z91', 16.00), ('P3-Z92', 9.00)) AS v(code, sqm)
JOIN core.pavilion p ON p.code = 'P3'
JOIN core.edition e ON e.year = 2024;

INSERT INTO core.stand_edition (stand_id, edition_id, commercial_status)
SELECT s.stand_id, e.edition_id, 'SOLD'
FROM (VALUES ('P3-Z91', 2024), ('P3-Z91', 2025), ('P3-Z92', 2025)) AS v(code, y)
JOIN core.stand s ON s.stand_code = v.code
JOIN core.edition e ON e.year = v.y;

INSERT INTO core.contract (contract_number, edition_id, exhibitor_id, status, signed_on, list_amount, discount_pct, net_amount)
SELECT v.numero, e.edition_id, x.exhibitor_id, 'SIGNED', v.firmato::date, v.listino, v.sconto, v.netto
FROM (VALUES ('T2024-911', 2024, 'ESP911', '2024-09-01', 1000.00, 0.0000, 1000.00),
             ('T2025-911', 2025, 'ESP911', '2025-09-01', 2000.00, 0.1000, 1800.00),
             ('T2025-912', 2025, 'ESP912', '2025-09-02',  500.00, 0.0000,  500.00))
     AS v(numero, y, esp, firmato, listino, sconto, netto)
JOIN core.edition e ON e.year = v.y
JOIN core.exhibitor x ON x.exhibitor_code = v.esp;

INSERT INTO core.contract_stand (contract_id, stand_edition_id, edition_id)
SELECT c.contract_id, se.stand_edition_id, c.edition_id
FROM (VALUES ('T2024-911', 'P3-Z91'), ('T2025-911', 'P3-Z91'), ('T2025-912', 'P3-Z92')) AS v(numero, code)
JOIN core.contract c ON c.contract_number = v.numero
JOIN core.stand s ON s.stand_code = v.code
JOIN core.stand_edition se ON se.stand_id = s.stand_id AND se.edition_id = c.edition_id;

INSERT INTO core.payment (contract_id, kind, due_on, due_amount, paid_on, paid_amount)
SELECT c.contract_id, v.kind, v.scadenza::date, v.dovuto, v.pagato_il::date, v.pagato
FROM (VALUES ('DEPOSIT', '2025-09-16', 540.00, '2025-09-10', 540.00),
             ('BALANCE', '2025-11-19', 1260.00, NULL, NULL::numeric))
     AS v(kind, scadenza, dovuto, pagato_il, pagato)
JOIN core.contract c ON c.contract_number = 'T2025-911';

-- Visite solo nel 2025: il 2024 resta "dato mancante".
INSERT INTO core.stand_visit_hourly (stand_edition_id, visit_date, visit_hour, scans, source_id)
SELECT se.stand_edition_id, v.giorno::date, v.ora, v.n, d.source_id
FROM (VALUES ('P3-Z91', '2025-12-19', 10, 5), ('P3-Z91', '2025-12-19', 11, 7), ('P3-Z92', '2025-12-19', 10, 99))
     AS v(code, giorno, ora, n)
JOIN core.stand s ON s.stand_code = v.code
JOIN core.edition e ON e.year = 2025
JOIN core.stand_edition se ON se.stand_id = s.stand_id AND se.edition_id = e.edition_id
JOIN core.data_source d ON d.code = 'VISITE_2025';
