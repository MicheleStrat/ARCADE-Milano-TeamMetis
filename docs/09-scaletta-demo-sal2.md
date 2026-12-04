# Scaletta della demo (SAL 2, 4 dicembre 2026)

Demo in locale, su Windows. Provata il 2/12 sul computer di sviluppo. Il server Azure non è stato provato.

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

## 6. Portale espositori

Aprire `http://localhost:4200/accesso`, ID `136`.

Dopo l'accesso si arriva sulla **Home** (pagamenti da fare, stand, ultima edizione). Mostrare poi **Riepilogo**, **Visite**, **Contratto** ed **Esci**.

**Da dire:** accesso, logout e profilo vengono dal backend; i numeri delle quattro pagine sono **inventati** e non sono quelli di questo espositore. Il contratto venduto al punto 4 non compare nel portale. L'isolamento dei dati sugli endpoint non è completato perché gli endpoint dei dati mancano.

## Se qualcosa va storto

| Problema | Cosa fare |
|---|---|
| "La porta ... è occupata" | `ferma`, poi `avvia`. Se resta occupata, chiudere il programma indicato. |
| Il backend non risponde | Leggere `local-data/demo-logs/backend.log`. |
| "Nessuno stand libero" o contratti di prove precedenti | `ferma`, `ripristina`, `avvia`. |
| Pagina ricaricata | Il token sta solo in memoria: rifare l'accesso. |
| Fermo più di 15 minuti | La sessione scade: rifare l'accesso. |

L'accesso di prova non chiede password: la demo è solo per questo computer.
