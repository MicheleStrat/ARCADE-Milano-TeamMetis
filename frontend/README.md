# Portale espositori (BID-06)

Applicazione Angular 21. Specifica: `docs/superpowers/specs/2026-11-28-bid06-portale-espositori-design.md`.

## Cosa fa oggi

- **Dal backend:** accesso di prova, logout, profilo, e i dati di Home (pagamenti da fare, stand, ultima edizione), Riepilogo, Visite e Contratto, dagli endpoint `/portal/me/**`.
- La separazione dei dati tra espositori (`#39`) è provata dai test del backend sui tre endpoint.
- **Sito pubblico, senza accesso:** `/` (la fiera, per chi vuole conoscerla), `/espositori` ("Vuoi partecipare?": padiglioni e prezzi), `/espositori/stand` (stand liberi e filtri), `/espositori/richiesta/:codice` (richiesta). Le chiamate a `/api/v1/public/**` partono senza token.
- I dati in `src/app/data/demo-data.ts` sono inventati e servono solo ai test.

## Avvio

Servono Node 24 e il backend avviato con il profilo `dev` (vedi `backend/README.md`), sulla porta 8080.

```bash
cd frontend
npm install
npx ng serve
```

Il portale è su `http://localhost:4200`. Le richieste a `/api` vanno al backend con il proxy di sviluppo (`proxy.conf.json`).

**L'accesso di prova non chiede una password** e permette di entrare come qualunque espositore: va usato solo per lo sviluppo. Il backend con il profilo `dev` non va messo online.

Il token resta solo in memoria: ricaricando la pagina si rifà l'accesso.

## Test e build

```bash
npx ng test --watch=false
npx ng build
```

## Sorgenti dei dati del portale

Le pagine leggono i token `CONTRACTS`, `VISITS` e `KPI` (`src/app/data/sources.ts`), che chiamano le API con `HttpClient`: il token di accesso lo aggiunge l'interceptor. Una sorgente con `demo = true` fa comparire l'etichetta "dati demo".

## Dashboard staff (BID-05)

Specifica: `docs/superpowers/specs/2026-11-30-bid05-dashboard-staff-design.md`. Accesso di prova su `http://localhost:4200/staff/accesso` (ruolo `OPS`, nome operatore senza password; ogni persona usa un nome diverso).

- **Tutti i dati sono una giornata inventata**, dalle 09:00 alle 17:30, che avanza di 15 minuti ogni 3 secondi. **Non rilegge i dati del 2025.**
- Le **capienze sono di prova** (P1 1200, P2 900, P3 600, inventate), modificabili e valide solo sulla schermata. Con i valori iniziali l'allarme di P2 compare alle 11:45 e sparisce alle 13:30.
- "Comandi della simulazione": Pausa, Ricomincia, Interrompi aggiornamenti.
- Restano le regole di sessione: uscita dopo 15 minuti senza attività (avviso un minuto prima) e durata di 60 minuti (avviso 5 minuti prima).
- Per usare dati veri: scrivere una sorgente che implementa `OpsSource` (`src/app/staff/ops-source.ts`) con `demo = false` e registrarla per il token `OPS_SOURCE`. Servono gli endpoint `/ops/*`; la cornice usa ancora `Simulation` per avviarsi e per i comandi di prova, che vanno rimossi insieme.

## Se il backend non parte su Windows

Se Tomcat si ferma con `Unable to establish loopback connection`, Java non riesce a usare la cartella predefinita per un socket interno. Si può indicarne un'altra, esistente e scrivibile, prima di avviare il backend (PowerShell):

```powershell
$env:JAVA_TOOL_OPTIONS = "-Djdk.net.unixdomain.tmpdir=C:/percorso/di/una/cartella"
```

È successo il 30/11 sul computer di sviluppo; non dipende dal codice del progetto.
