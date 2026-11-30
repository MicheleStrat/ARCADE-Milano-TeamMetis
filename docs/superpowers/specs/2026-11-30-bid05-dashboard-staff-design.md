# BID-05 — Dashboard operativa per lo staff: prima versione (specifica)

Data: 30 novembre 2026 · Responsabile: Mattia · Stato: **approvata il 30/11** · Ramo: `task-05`

## 1. Obiettivo

Aiutare lo **staff in fiera** a **evitare affollamenti**: vedere subito quanto è pieno ogni padiglione e dove intervenire. Prima versione per **computer**, dimostrabile al SAL 2 del 4/12, con **dati demo**.

La schermata "Live e mappa" del BAD è per la sola direzione (riferito da Fabrizio il 28/11).

| Issue | Cosa copre questa versione |
|---|---|
| `#29` ingressi e presenti | Ingressi e presenze **stimate**, con dati demo. Le definizioni dei KPI (SHARED-01) vanno ricontrollate prima dei dati veri. |
| `#30` dati per padiglione | Riquadri e avvisi per P1, P2, P3, con dati demo. |
| `#31` picchi e andamento | Grafico della giornata simulata e picco per padiglione. |
| `#32` visite agli stand | Classifica e andamento per ora, con dati demo. |
| `#33` API e aggiornamento | **Parziale**: aggiornamento e stato "non aggiornato" provati sulla simulazione. Il collegamento alle API `/ops/*` resta da fare. |

### Fuori da questa versione
Dati veri e rilettura dei dati del 2025, endpoint `/ops/*` e `/kpi/*`, capienze salvate sul server, notifiche sonore o sul telefono, grande schermo, telefono e tablet, mappa degli stand, login vero dello staff.

**La simulazione non rilegge i dati del 2025.** Il product owner aveva parlato di un simulatore che li rilegge: se è quello che ci si aspetta al SAL 2, servono backend ed endpoint, e va detto prima.

## 2. Schermate

### 2.0 Accesso di prova dello staff (`/staff/accesso`)
- Un campo: nome dell'operatore, da 3 a 30 caratteri tra lettere minuscole, numeri, punto e trattino. Un valore non valido mostra un messaggio e non invia richieste.
- Il portale chiama `POST /dev/token` con ruolo `OPS` e `username` = `staff-<nome>`, poi controlla con `GET /me` che l'utente abbia il ruolo `OPS`; altrimenti esegue il logout.
- Il prefisso `staff-` evita che un nome coincida con quello di un espositore (`espositore-<id>`).
- Ogni persona deve usare un nome diverso: chi usa lo stesso nome è lo stesso utente, e il logout di uno chiude le sessioni di tutti.
- La pagina dice che è un **accesso di prova senza password**. Un collegamento porta all'accesso espositori, e viceversa.

Menu delle pagine dello staff: **Affollamento**, **Ingressi e andamento**, **Stand**, nome dell'operatore e **Esci**.

### 2.1 Affollamento (`/staff/affollamento`, pagina iniziale)
- **Fascia degli avvisi:** i padiglioni al 90% o oltre, dal più pieno. Sta in cima a **tutte le pagine dello staff**. Ai lettori di schermo si annunciano solo gli avvisi **nuovi**, non il testo che cambia a ogni aggiornamento.
- **Un riquadro per padiglione:** percentuale, presenze stimate sulla capienza, andamento, e dal 90% **icona e scritta di allarme** oltre al colore. La percentuale può superare 100.
- **Capienze modificabili:** numeri interi da 1 a 100000. Un valore non valido mostra un messaggio e lascia il precedente. Scritta fissa: **"Capienze di prova, valide solo su questa schermata"**.
- **Permanenza ipotizzata:** da 15 a 360 minuti, a passi di 15, iniziale 90. Cambiandola le stime si ricalcolano, in tutte le pagine.
- Capienze iniziali **inventate**: P1 1200, P2 900, P3 600.

### 2.2 Ingressi e andamento (`/staff/ingressi`)
- **Ingressi in fiera** fino all'ora simulata: persone contate una volta al giorno (un Family conta le persone, fino a quattro). È una serie inventata a parte, non la somma dei padiglioni.
- **Ingressi ai varchi di ogni padiglione.**
- **Grafico delle presenze stimate** durante la giornata, per padiglione, con una tabella di testo equivalente.
- **Picco** di ogni padiglione: valore e ora; a parità di valore, il primo.
- I padiglioni **non vengono sommati**.

### 2.3 Stand (`/staff/stand`)
Classifica degli stand per visite fino all'ora simulata e visite totali per ora. Solo numeri complessivi; codici stand inventati (`DEMO-…`). Una visita non è un contatto.

### 2.4 In tutte le pagine
- Etichetta **"dati demo"** e **ora simulata dell'ultimo aggiornamento**, con le presenze sempre indicate come **stime**.
- Stati distinti:

| Stato | Quando | Cosa si mostra |
|---|---|---|
| Aggiornato | la simulazione avanza | Avvisi; se non ce ne sono: "Nessun padiglione al 90% o oltre (stima delle HH:MM)" |
| In pausa | pausa voluta | "Simulazione in pausa", dati fermi all'ora indicata |
| Non aggiornato | tre aggiornamenti mancati di seguito (la pausa non conta) | "Dati non aggiornati dalle HH:MM" |
| Concluso | fine della giornata simulata | "Giornata simulata conclusa" |
| Non ancora disponibili | prima del primo aggiornamento | "In attesa dei dati" |

- Se valgono più condizioni, prevale la prima tra: Concluso, Non aggiornato, In pausa. Una pausa non nasconde quindi un'interruzione già rilevata.
- Fuori dallo stato "Aggiornato" le ultime cifre e gli avvisi già attivi restano visibili con la loro ora, ma **non compare mai** il messaggio che nessun padiglione è al 90%.

### 2.5 Stile
Come il portale: stile del mockup, testi scuri, stati riconoscibili senza colore, con `prefers-reduced-motion` e `prefers-reduced-transparency` rispettati.

## 3. Simulazione
- Una giornata **inventata**, dalle 09:00 alle 17:30, a passi di 15 minuti. L'orario è quello usato per il 2024 e il 2025.
- Un passo ogni **3 secondi** reali. La prima stima è alle 09:15.
- **Ripetibile:** a ogni ripartenza gli stessi numeri.
- Con capienze e permanenza iniziali, **P2 supera il 90% intorno a metà giornata e poi rientra**; P1 e P3 restano sotto il 90%.
- Comandi, in una zona separata intitolata **"Comandi della simulazione"**: Pausa/Riprendi, Ricomincia, Interrompi/Riattiva aggiornamenti.
- "Interrompi" simula la sorgente che non risponde: l'orario mostrato si ferma e, dopo tre intervalli, lo stato diventa "Non aggiornato".
- Parte all'accesso, continua cambiando pagina, e alla fine della sessione si azzera insieme a capienze e permanenza.

## 4. Regole di calcolo
- **Presenza stimata** al momento `t` con permanenza `N`: persone entrate nel padiglione nell'intervallo `(t − N, t]`.
- **Percentuale:** `presenza × 100 / capienza`, arrotondata per difetto.
- **Avviso:** quando `presenza ≥ 90%` della capienza, confrontato con numeri interi. Così l'89,9% si mostra 89% e non è in allarme.
- **Andamento:** differenza rispetto a 30 minuti prima. Se è almeno 5 punti di capienza: "in aumento" o "in calo"; altrimenti "stabile"; senza un dato di 30 minuti prima: "non disponibile".
- **Dato mancante:** "—" con spiegazione, mai zero.

Le regole stanno in funzioni separate dalle pagine e dalla simulazione.

## 5. Struttura

La dashboard sta nell'applicazione in `frontend/`, sotto `src/app/staff/`.

| Parte | Compito | Dipende da |
|---|---|---|
| Sorgente operativa | interfaccia con la situazione attuale; dichiara se è demo | niente |
| Simulazione | implementa la sorgente, con i comandi | Sorgente |
| Regole di affollamento | funzioni pure della sezione 4 e stato dei dati | niente |
| Impostazioni di prova | capienze e permanenza, solo in memoria | niente |
| Pagine e accesso staff | mostrano i risultati | le parti sopra e la sessione |

Un domani si sostituisce la sorgente con una che legge `/ops/overview`, `/ops/presence` e `/ops/stand-visits`; le regole che il server già applica (presenze) andranno prese dal server e non ricalcolate. La funzione `analytics.presence_estimate` va prima ricontrollata: risulta contare i biglietti e non le persone dei Family.

**Avvertenza per la sorgente vera:** oggi "non aggiornato" conta i passi mancati dallo stesso timer della simulazione, ed è corretto perché l'orologio è simulato. Una sorgente che legge `/ops/*` deve invece stabilirlo dall'**età reale** dell'ultima risposta valida, altrimenti una scheda rallentata o un'interrogazione bloccata non risulterebbero mai "non aggiornate".

**Backend:** nessuna modifica e nessuna migrazione. `/dev/token`, `/me` e `/auth/logout` supportano già il ruolo `OPS`.

## 6. Sessione e logout

Restano le regole del portale (specifica BID-06, sezione 5), con queste modifiche.

### 6.1 Sessione comune
La sessione in Angular diventa comune alle due aree: **area** (`espositore` o `staff`), **utente** (il `sub`: `espositore-<id>` o `staff-<nome>`) e token in memoria. Gli avvisi tra schede (logout e attività) valgono per lo **stesso utente**.

- Le pagine dello staff richiedono una sessione staff, quelle degli espositori una sessione espositore. Chi ha l'altra viene riportato alla propria area.
- Dopo la fine della sessione si torna all'accesso **dell'area in cui si era**.
- È una protezione delle sole schermate: i dati veri vanno protetti dal backend.

### 6.2 Avvisi (area staff) — scelta A
Chi controlla gli affollamenti può guardare senza toccare. Le durate **non cambiano**.
- **Inattività:** dopo 14 minuti senza attività in tutte le schede dell'utente compare un avviso ben visibile: "Tra un minuto esci per inattività: muovi il mouse per restare collegato". Un'attività lo chiude e invia **subito** `GET /me`, senza aspettare il segnale periodico. Dopo 15 minuti senza attività avviene il logout.
- **Durata massima:** 5 minuti prima della scadenza compare "La sessione termina alle HH:MM: poi servirà rifare l'accesso". Non si può prolungare.

### 6.3 Scadenza (entrambe le aree)
Il portale conosce la durata del token dalla risposta di `/dev/token` (`expiresInSeconds`). **All'ora di scadenza** cancella token e dati e torna all'accesso con "Sessione scaduta. Accedi di nuovo.", senza aspettare una richiesta. Non chiama il logout: quella sessione è già finita sul server, e le altre non vanno toccate. Anche dopo la sospensione del computer, la scadenza si controlla con l'ora, non solo con i timer.

*Questa regola cambia anche il portale espositori: oggi, scaduto il token, i dati restano sullo schermo finché non parte una richiesta.*

### 6.4 Limiti
- `/dev/token` rilascia token di qualunque ruolo senza password: solo sviluppo.
- Tra dispositivi o browser diversi, l'inattività di uno chiude anche le altre sessioni dello stesso utente.
- Uscita per inattività e durata di 60 minuti vanno ridiscusse per l'uso vero in fiera, insieme al login vero.

## 7. Errori

| Caso | Comportamento |
|---|---|
| Accesso non riuscito | messaggio, nessuna sessione aperta |
| Utente senza ruolo `OPS` | logout e "Accesso non consentito" |
| 401 | fine sessione |
| Errore durante il logout | "Logout non confermato", come nel portale |
| Sorgente che non risponde | stato "Non aggiornato" (2.4) |

## 8. Test (scritti prima del codice)

**Regole:** 89%, 89,9% e 90%; oltre 100%; capienze non valide (vuota, 0, negativa, decimale, con lettere, oltre il limite); permanenza cambiata e valori non ammessi; andamento in aumento, in calo, stabile e non disponibile; picco con valori uguali; i cinque stati di 2.4; mai "nessun padiglione al 90%" fuori da "Aggiornato".

**Simulazione:** ripetibile; con i valori iniziali solo P2 supera il 90% e rientra; pausa, ripartenza, interruzione, fine giornata; azzeramento alla fine della sessione.

**Pagine:** etichetta demo, "stima", icona e scritta oltre al colore, nessuna somma dei padiglioni, nome operatore non valido senza richieste.

**Sessione:** tutti i test esistenti continuano a passare; accesso staff con e senza ruolo `OPS`; le due aree non si aprono a vicenda; ritorno all'accesso dell'area giusta; schede dello stesso utente e di un utente diverso, anche tra le due aree; avviso a 14 minuti, chiusura con attività e `GET /me` immediato; avviso a 5 minuti dalla scadenza; alla scadenza dati cancellati senza chiamare il logout, anche dopo una sospensione; token mai salvato nel browser.

**Prova nel browser:** giornata simulata completa con la comparsa e scomparsa dell'avviso, interruzione, logout con riuso del vecchio token (401), due schede, aree separate, larghezza 1280 px e tastiera.

## 9. Punti aperti

| Punto | Con chi |
|---|---|
| Capienze vere di P1, P2, P3 e dove salvarle | product owner, poi team BID |
| Al SAL 2 basta la giornata inventata o serve rileggere il 2025? | docente o product owner |
| Chi scrive `/ops/*` e correzione della stima per i Family | Alessandro |
| Definizioni di ingressi e visitatori (SHARED-01) | gruppo |
| Durata delle sessioni per l'uso in fiera | gruppo |
