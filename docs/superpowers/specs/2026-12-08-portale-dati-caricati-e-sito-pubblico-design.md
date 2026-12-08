# Portale con i dati caricati e sito pubblico degli stand

Data: 8 dicembre 2026 · Per la presentazione finale dell'11 dicembre · Stato: **da rivedere**

## Obiettivo

Alla presentazione finale si mostrano due cose che oggi mancano:

1. **Portale espositori:** contratti, visite e risultati presi dal database invece che inventati.
2. **Sito pubblico:** un'azienda che non è ancora espositore vede gli stand liberi e ne chiede uno.

Dopo l'11 non sono previste altre modifiche. Conta ciò che funziona quel giorno, in locale.

**Ordine:** prima la parte 1, poi la parte 2. Le due parti sono indipendenti: se la 2 ritarda, la 1 resta completa.

**Task coinvolte:** `#36`, `#37`, `#38`, `#39`. `/portal/me/**` appartiene a BID-04 (Alessandro): va avvisato prima di iniziare.

**Le scelte del sito pubblico sono ipotesi di lavoro:** i product owner non hanno risposto alle domande di [10-domande-product-owner.md](../../10-domande-product-owner.md).

---

## Parte 1 — Portale con i dati caricati

### Backend

Tre endpoint in sola lettura, come in [openapi.yaml](../../api/openapi.yaml):

| Endpoint | Vista | Ordine |
|---|---|---|
| `GET /portal/me/contracts` | `portal.v_my_contracts` | edizione decrescente |
| `GET /portal/me/visits?editionId=` | `portal.v_my_visits_hourly` | edizione, stand, giorno, ora |
| `GET /portal/me/kpi` | `portal.v_my_kpi` | edizione crescente |

- Solo ruolo `EXHIBITOR`. Il ruolo del database è sempre `PORTAL`, anche se il token ha pure un ruolo staff.
- L'espositore viene **solo** dal token. Nessun parametro con l'id dell'espositore.
- Senza `exhibitor_id` nel token: `404 PORTAL_PROFILE_NOT_FOUND`, senza interrogare il database.
- Nessun dato: `200` con lista vuota.
- `editionId` è facoltativo; un'edizione inesistente dà lista vuota.
- Un valore mancante resta `null`, mai zero. Le unità sono quelle delle viste: `discountPct` è una frazione, le variazioni sono percentuali.
- Nessuna migrazione.

**Isolamento.** Le viste non espongono l'id dell'espositore, quindi non si può aggiungere un secondo filtro nel backend come in `/portal/me`: la separazione dipende dal filtro dentro la vista (`core.current_exhibitor_id()`). Per questo i test di isolamento sono obbligatori.

### Frontend

- Le sorgenti `CONTRACTS`, `VISITS` e `KPI` leggono le API, con `demo = false`. Le etichette "dati demo" spariscono da sole.
- I dati inventati restano solo per i test automatici.
- **"Ultima edizione"** (Home) e i riquadri in alto del Riepilogo usano l'edizione più recente **che ha le visite**; se nessuna le ha, la più recente. Senza questa regola, dopo la vendita di un contratto 2026 si vedrebbe il 2026 senza dati. La tabella di confronto mostra tutte le edizioni.
- Il riquadro "Il tuo stand" non cambia: mostra il contratto più recente, con l'anno.
- Errori e attese: come oggi (messaggio e "riprova"; con `401` si esce).

### Test

- Per ogni endpoint: l'espositore A vede solo i propri dati e B solo i suoi; senza `exhibitor_id` risponde 404; lo staff riceve 403; senza token 401.
- Valori mancanti restituiti come `null`.
- Frontend: sorgenti collegate agli indirizzi giusti e regola dell'ultima edizione.

---

## Parte 2 — Sito pubblico degli stand

### Percorso

`/espositori` → `/espositori/stand` → `/espositori/richiesta/:codice` → conferma.

| Pagina | Contenuto |
|---|---|
| `/espositori` | Presentazione (testi nostri, indicati come bozza), i tre padiglioni con il prezzo al m², pulsante verso gli stand |
| `/espositori/stand` | Stand liberi, filtri per padiglione, posizione e metri quadrati minimi e massimi, prezzo indicativo IVA esclusa "da confermare" |
| `/espositori/richiesta/:codice` | Riepilogo dello stand e modulo; dopo l'invio, numero della richiesta |

- Pagine senza accesso, visibili anche a chi è già entrato.
- Dalla pagina `/accesso` un collegamento "Non sei ancora espositore? Guarda gli stand".
- Non si mostrano date dell'evento (quelle del 2026 sono inventate), nomi di altri espositori né numeri delle edizioni passate.
- L'interceptor oggi annulla ogni richiesta senza sessione: gli indirizzi `/api/v1/public/**` vanno esclusi e inviati **senza** token.

### Modulo

| Campo | Regola |
|---|---|
| Ragione sociale | obbligatoria, max 200 caratteri |
| Partita IVA | obbligatoria; senza spazi e in maiuscolo, 8–14 lettere o cifre |
| Categoria | obbligatoria, tra quelle esistenti |
| Città | obbligatoria, max 100 |
| Referente | obbligatorio, max 100 |
| Email | obbligatoria, formato valido, max 200 |
| Presa visione dell'informativa | obbligatoria; il testo è un segnaposto dichiarato |

### API

**`GET /public/stands`** — senza accesso. Per l'edizione in vendita (la prima `SALES_OPEN` con listino pubblicato) restituisce:

- anno dell'edizione;
- padiglioni con prezzo al m²;
- categorie;
- stand `AVAILABLE`: codice, padiglione, metri quadrati, posizione, prezzo indicativo.

Il prezzo lo calcola il server con la stessa regola dei preventivi (`PricingCalculator`): spazio più maggiorazione di posizione. Se il listino non basta a calcolarlo il prezzo è `null` e le pagine scrivono "su richiesta". Senza edizione in vendita o listino pubblicato: lista vuota.

**`POST /public/stand-requests`** — senza accesso. Risponde `201` con il **solo** numero della richiesta.

- Dati non validi: `422 VALIDATION_ERROR`, con i campi.
- Stand inesistente o non più libero: `422 STAND_NOT_SELLABLE`.
- Non dice mai se la partita IVA è già in anagrafica.
- La richiesta **non blocca** lo stand e non crea espositori, preventivi o utenti. Più richieste sullo stesso stand sono ammesse.

Nel backend si aprono senza accesso solo questi due indirizzi, con il metodo indicato. Tutto il resto resta negato.

### Database

Migrazione `V17`, ripetibile come le precedenti:

- **`core.stand_request`:** id progressivo, numero della richiesta (`RIC-…`) derivato dall'id, edizione, stand per edizione, i campi del modulo, data di creazione.
- **Ruolo `arcade_public`** (senza login, dato ad `arcade_backend`): legge edizioni, padiglioni, stand, listino e categorie; inserisce richieste; della richiesta può rileggere solo il numero. Nessun accesso ad espositori, contratti, pagamenti o sessioni.
- Sulla nuova tabella si tolgono i permessi predefiniti: `arcade_app` può solo leggerla (ne fa parte anche `arcade_powerapp`, quindi il BAD può leggerla).
- I dati di prova dei test devono dare `arcade_public` al ruolo di test.

### Demo

`.\scripts\demo.ps1 richieste` elenca le richieste arrivate. `ripristina` le cancella, perché ricrea la copia.

### Test

- Il catalogo contiene solo stand liberi e nessun dato di espositori; il prezzo coincide con quello di un preventivo sullo stesso stand.
- Richiesta valida salvata; ogni campo non valido segnalato; stand venduto rifiutato.
- `arcade_public` non riesce a leggere espositori, contratti e richieste.
- Gli altri indirizzi senza token continuano a rispondere 401.
- Frontend: filtri, invio, errori del modulo, doppio clic bloccato, richieste senza token.
- Prova completa nel browser con `demo.ps1`.

---

## Fuori perimetro

Mappa; pagamenti; email; preventivo o contratto automatico; accesso al portale per chi si registra; schermata per il commerciale; limite al numero di invii (il backend ascolta solo in locale: **non va pubblicato così**); dashboard staff con dati veri; login con Entra ID; il ramo `Task-04`.

## Limiti da dichiarare alla presentazione

- La dashboard staff resta con dati demo.
- I giorni di apertura 2026 sono inventati: acconto e saldo del contratto venduto in demo possono risultare già scaduti.
- Il sito pubblico usa testi e informativa segnaposto; nella demo solo dati inventati.

## Calendario e soglia di rinuncia

| Quando | Cosa |
|---|---|
| Mer 9 | Parte 1 completa e provata; inizio parte 2 |
| Gio 10 mattina | Parte 2 |
| **Gio 10 ore 12** | Se il backend della parte 2 non va, le pagine restano con dati dichiarati demo e senza invio vero |
| Gio 10 pomeriggio | Nessuna funzione nuova: prova completa della presentazione |
