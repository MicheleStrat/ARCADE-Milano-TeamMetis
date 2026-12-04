# Portale espositori (BID-06)

Applicazione Angular 21. Specifica: `docs/superpowers/specs/2026-11-28-bid06-portale-espositori-design.md`.

## Cosa fa oggi

- **Dal backend vero:** accesso di prova, logout e profilo.
- **Dati demo (inventati):** Home (pagina iniziale: pagamenti da fare, stand, ultima edizione), Riepilogo, Visite e Contratto. L'etichetta "dati demo" lo segnala.
- La separazione dei dati tra espositori (`#39`) **non è completata**: richiede gli endpoint `/portal/me/**` e i loro test.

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

## Collegare un endpoint vero

1. Scrivere una sorgente che implementa `DataSource<T>` (`src/app/data/sources.ts`) con `demo = false` e legge l'endpoint con `HttpClient`: il token lo aggiunge l'interceptor.
2. Registrarla in `app.config.ts` al posto di quella demo, con il token `CONTRACTS`, `VISITS` o `KPI`. Le pagine non cambiano e l'etichetta demo sparisce da sola.
3. Nel backend autorizzare il percorso in `SecurityConfig` e provare che un espositore non veda i dati di un altro.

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
