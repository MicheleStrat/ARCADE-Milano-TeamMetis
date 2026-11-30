# Decisioni condivise BID / BAD

Registro delle decisioni che toccano sia il BID sia il BAD. Ogni voce riporta data, decisione, motivo e cosa è stato verificato.

## B1 — Come Power Apps e Power BI accedono ai dati

**Data:** 13 novembre 2026 · **Responsabile:** Mattia Billong (team leader BID)

**Stato:** concordata con il BAD.

**Contesto.** Il BAD aveva scelto l'accesso diretto a PostgreSQL (B-08); il BID aveva deciso di passare solo dalle API (R-03).

**Decisione.**

1. **Scritture e regole di business** (preventivi, contratti, acconti, anti-doppia vendita, importi, stati): **solo tramite API**. Power Apps le richiama con un connettore personalizzato generato da `docs/api/openapi.yaml`. Nessuna scrittura diretta sul database.
2. **Letture per le dashboard BI**: il BAD può leggere **direttamente da PostgreSQL** con il ruolo `arcade_bi`, in sola lettura e **solo sullo schema `analytics`**.

**Motivo.** Il BAD mantiene l'accesso diretto che aveva scelto per le dashboard. Il BID mantiene il controllo di tutto ciò che modifica i dati, quindi vincoli, audit e autorizzazioni non vengono aggirati.

**Cosa può fare `arcade_bi`** (verificato il 13/11/2026 sul database locale, copia dei dati Azure):

- usa solo lo schema `analytics` e legge tutte le 29 viste;
- non ha nessun permesso di scrittura;
- non ha accesso a `core`, `staging`, `dq`, `portal` (prova: `SELECT` su `core.exhibitor` rifiutato).

**Dati per singola riga visibili al BAD:** letture ai tornelli con `ticket_code` (`fact_gate_reading`), biglietti (`fact_ticket`) e contatti raccolti (`fact_stand_lead`). Le viste non contengono email né hash e usano la fascia d'età, non l'età. Per email e minorenni la decisione è quella già presa: si trattano con gli hash.

**Limiti noti.**

- Le viste `analytics` girano con i diritti del proprietario e bypassano la sicurezza per riga: `arcade_bi` vede **tutti** gli espositori. Va bene per le dashboard dello staff; **non** si usa Power BI per mostrare dati a un singolo espositore (per quello c'è il portale, via API).
- Il permesso vale per le viste esistenti. Ogni vista nuova in `analytics` richiede un `GRANT SELECT` a `arcade_bi`.

**Da fare / non verificato.**

- Creare l'account di login (es. `arcade_powerbi`, `IN ROLE arcade_bi`) sul server Azure, con la password fuori dal repository. Oggi `arcade_bi` è un gruppo senza login.
- Verificare che il server Azure abbia gli stessi permessi del database locale.
- Il connettore PostgreSQL di Power Apps/Power BI richiede una licenza premium e, se il database non è pubblico, un gateway. Non sono stati verificati.
- L'importazione del contratto OpenAPI in Power Platform non è stata provata.

## B3a — Preventivi e contratti via API

**Data:** 16 novembre 2026 · **Responsabile:** Mattia Billong (team leader BID) · **Stato:** implementata nel backend; **da comunicare** al BAD e a chi sviluppa Angular (Michele)

**Cosa c'è.** `POST /quotes`, `GET /quotes/{id}`, `POST /quotes/{id}/send`, `/confirm`, `POST /quotes/{id}/contract`, `GET /contracts/{id}`. I prezzi li calcola il server dal listino; gli stand si riservano alla creazione del preventivo e passano a venduti alla conversione. `Idempotency-Key` (24 ore) sulle creazioni e `If-Match` (rowVersion) su invio e conferma.

**Codici di errore nuovi** (modifica compatibile del contratto): `EDITION_DATES_MISSING` (422), `PRICE_LIST_CONDITIONS_MISSING` (422), `INVALID_STATE_TRANSITION` (409), `STAND_NOT_SELLABLE` (422). I codici di formato usano `VALIDATION_ERROR` come da contratto.

**Assunzioni da confermare coi product owner**

| Assunzione | Valore | Dove si cambia |
|---|---|---|
| Durata della riserva degli stand | 14 giorni | `arcade.quote.reservation-days` |
| Scadenza dell'acconto | 15 giorni dopo la firma (domanda D34 senza risposta) | `arcade.contract.deposit-due-days` |
| Scadenza del saldo | primo giorno dell'edizione meno `balance_days_before` del listino | dati |
| Edizione per i preventivi | solo `SALES_OPEN`, con listino `PUBLISHED` | — |
| Un contratto per espositore ed edizione | non imposto (decisione D-07 non confermata) | — |

**Non verificato.** L'edizione 2026 non ha giorni di apertura nel database: finché non ci sono, la conversione risponde `422 EDITION_DATES_MISSING`. Il listino reale lo carica B7. Tutto è provato solo con dati di test, non sul server Azure.

---

## Sessioni e logout (BID-06)

**Data:** 30 novembre 2026 · **Responsabile:** Mattia Billong · **Stato:** implementata nel backend e provata con i test; **da comunicare** al BAD e a chi usa le API.

- Ogni token emesso dal backend ha una sessione in `core.app_session` (migrazione `V16`). Il token non viene salvato.
- Una richiesta è accettata solo se la sessione è attiva: non revocata, non scaduta (60 minuti) e usata da meno di 15 minuti. Se la verifica non è possibile il backend risponde 503.
- `POST /auth/logout` chiude tutte le sessioni dell'utente.
- La tabella è gestita solo con il ruolo `arcade_session`, assegnato ad `arcade_backend`. **Non va assegnato ad altri account.** `arcade_app` non ha permessi su questa tabella. Chi usa `arcade_backend`, o amministra il database, può invece gestire le sessioni.
- I token emessi prima di questa modifica non funzionano più.
- Con un fornitore di identità esterno (per esempio Entra ID) il logout va riprogettato.

**Numerazione delle migrazioni.** Il BAD ha le `V6`–`V15` in `bad/database` (ramo `BAD`), eseguite sul server dopo le `V1`–`V5` del BID; la sua `V6` è diversa da quella del BID. Il BID usa quindi `V16`: **da concordare**, insieme al modo di applicare sul server la `V6` del BID e la `V16`. Provate il 30/11 solo in un database vuoto usa e getta (`V1`–`V5`, BAD `V6`–`V15`, `V6` BID), non sul server.
