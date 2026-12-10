# Scaletta della demo (presentazione finale, 11 dicembre 2026)

Demo in locale, su Windows, sul computer di sviluppo. Il server Azure non è stato provato.

Punti 1–3 provati il 2/12 (SAL 2). Punti 4, 6 e 7 provati l'8/12; del punto 5, l'8/12 sono stati ricontrollati solo accesso e Affollamento.

## Prima di cominciare

Servono Docker Desktop, Java 25, Node 24, il file `.env`, il contenitore `arcade-db` con i dati 2024/2025 caricati e `npm install` già eseguito in `frontend/`.

I comandi si lanciano dalla radice del repository.

**La sera prima o un'ora prima** (ricrea il database della demo; `arcade-db` viene solo letto):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\demo.ps1 ripristina
```

**Dieci minuti prima:**

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\demo.ps1 avvia
```

**Alla fine:**

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\demo.ps1 ferma
```

Dopo `ripristina` il database della demo è pronto per vendere un contratto. I log sono in `local-data/demo-logs/`.

## 1. Edizioni 2024 e 2025 caricate (dati veri)

```powershell
docker exec arcade-demo psql -U postgres -d arcade -c "select year, tickets_sold, persons_sold, tickets_validated, validation_rate_pct, passes_total, unique_daily_entries from analytics.kpi_visitors_edition where year < 2026 order by year"
```

```powershell
docker exec arcade-demo psql -U postgres -d arcade -c "select e.year, count(*) as contratti, sum(c.net_amount) as netto from core.contract c join core.edition e using (edition_id) group by e.year order by e.year"
```

| | 2024 | 2025 |
|---|---|---|
| Biglietti venduti | 35.719 | 42.556 |
| Persone | 42.979 | 51.259 |
| Passaggi ai tornelli | 46.824 | 55.992 |
| Contratti | 88 | 110 |
| Netto contrattualizzato (€) | 706.310,35 | 821.730,60 |

Se il nome utente o il database in `.env` non sono `postgres` e `arcade`, vanno cambiati nei comandi.

## 2. Anomalie

```powershell
docker exec arcade-demo psql -U postgres -d arcade -c "select source_code, status, rows_read, rows_loaded, rows_quarantined, rows_rejected, anomalies from analytics.kpi_data_quality_batch order by batch_id"
```

```powershell
docker exec arcade-demo psql -U postgres -d arcade -c "select severity, sum(anomalies) from analytics.kpi_data_quality_anomaly group by severity order by 2 desc"
```

48.967 anomalie registrate: 34.928 informative, 13.575 errori, 450 avvisi, 14 critiche. Nessuna riga in quarantena o scartata.

## 3. Riconciliazione

```powershell
docker exec arcade-demo psql -U postgres -d arcade -c "select check_code, edition_id, value_a, value_b, status from analytics.reconciliation_status where edition_id < 3 order by 1, 2"
```

`edition_id` 1 è il 2024, 2 è il 2025. I confronti REC-02, 03, 04, 05 e 07 coincidono.

**Da dire:** REC-01 (righe dei file), REC-06 (visite agli stand) e REC-08 (valori delle API) sono definiti ma non compaiono nella vista.

## 4. Contratto 2026 venduto

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\demo.ps1 contratto
```

Esegue preventivo, invio, conferma e conversione con le API vere. Risultato atteso dopo `ripristina`: contratto `C2026-0001`, netto 4.569,50 €, stand P1-C15 `SOLD`, acconto 1.370,85 € e saldo 3.198,65 €.

**Da dire:**
- I **giorni di apertura 2026 sono inventati** (18–20 dicembre), inseriti solo nel database della demo. Senza, la conversione risponde `422 EDITION_DATES_MISSING`.
- Acconto e saldo risultano **già scaduti** (18/11): il saldo scade 30 giorni prima dell'apertura e l'acconto non può scadere dopo il saldo.
- Non c'è una schermata di vendita: il back-office è del BAD, qui si mostrano le API.

Ogni nuova esecuzione vende un altro stand. Per tornare a `C2026-0001`: `ferma`, `ripristina`, `avvia`.

## 5. Dashboard staff (dati demo)

Aprire `http://localhost:4200/staff/accesso`, nome operatore `demo`.

La giornata simulata parte all'accesso e avanza di 15 minuti ogni 3 secondi.

1. **Affollamento:** a circa 35 secondi (11:45) compare l'allarme di P2; sparisce alle 13:30, dopo circa 55 secondi.
2. **Pausa** (in "Comandi della simulazione") quando si vuole spiegare con calma.
3. **Ingressi e andamento:** grafico, picchi, tabella dei valori.
4. **Stand:** classifica e visite per ora.
5. **Interrompi aggiornamenti:** dopo circa 10 secondi compare "Dati non aggiornati". Poi riattivare.
6. **Esci:** il messaggio conferma che le sessioni sono chiuse sul server.

**Da dire:** la giornata, le capienze e gli stand sono inventati; le presenze sono stime; il collegamento alle API `/ops/*` non è fatto.

## 6. Portale espositori (dati caricati)

Eseguire prima il punto 4, poi aprire `http://localhost:4200/accesso`, ID `136`.

1. **Home:** acconto e saldo 2026 da pagare, "Il tuo stand (2026)" P1-C15, ultima edizione (2025) con 208 visite.
2. **Riepilogo:** confronto 2024, 2025 e 2026. Le visite ci sono solo per il 2025; il 2024 e il 2026 mostrano "—".
3. **Visite:** 2025, totale 208, andamento per giorno e ora.
4. **Contratto:** il contratto appena venduto (`C2026-0001`) e quelli del 2025 e del 2024.
5. **Esci**, poi entrare con ID `137`: nome, stand e numeri cambiano.

**Da dire:**
- Contratti, visite e risultati vengono dal database; ogni espositore vede solo i propri (provato dai test).
- L'accesso è **di prova**, senza password: il login vero non è fatto.
- La data di firma è quella del giorno della demo; acconto e saldo 2026 risultano già scaduti (vedi punto 4).

## 7. Sito pubblico: richiesta di uno stand

Aprire `http://localhost:4200/`.

0. **La fiera:** pagina per chi vuole conoscerla; in fondo, "Vuoi partecipare?" porta le aziende agli stand. Date, sede e biglietti 2026 sono "da annunciare". Poi, dal menu, "Vuoi partecipare?".
1. **Presentazione:** i tre padiglioni con il prezzo al m².
2. **Stand:** 129 stand liberi dopo il punto 4; lo stand appena venduto (P1-C15) non c'è. Filtrare per padiglione, posizione e metri quadrati.
3. **Richiedi** su uno stand, inviare il modulo vuoto per mostrare i controlli, poi compilarlo con **dati inventati**.
4. Mostrare il numero della richiesta, poi elencare le richieste arrivate:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\demo.ps1 richieste
```

**Da dire:**
- La richiesta **non blocca** lo stand e non è un contratto: nessun pagamento, nessuna email, nessun accesso al portale per chi la invia.
- Non c'è una schermata per il commerciale: le richieste si leggono dal database.
- Testi e informativa privacy sono **segnaposto**; i prezzi sono da confermare, IVA esclusa.
- Le scelte del sito sono **ipotesi di lavoro**: i product owner non hanno ancora risposto ([10-domande-product-owner.md](10-domande-product-owner.md)).
- Non c'è un limite al numero di invii: il sito **non va pubblicato così**.

`ripristina` cancella le richieste, perché ricrea la copia del database.

## Se qualcosa va storto

| Problema | Cosa fare |
|---|---|
| "La porta ... è occupata" | `ferma`, poi `avvia`. Se resta occupata, chiudere il programma indicato. |
| Il backend non risponde | Leggere `local-data/demo-logs/backend.log`. |
| "Nessuno stand libero" o contratti di prove precedenti | `ferma`, `ripristina`, `avvia`. |
| Pagina ricaricata | Il token sta solo in memoria: rifare l'accesso. |
| Fermo più di 15 minuti | La sessione scade: rifare l'accesso. |

L'accesso di prova non chiede password: la demo è solo per questo computer.
