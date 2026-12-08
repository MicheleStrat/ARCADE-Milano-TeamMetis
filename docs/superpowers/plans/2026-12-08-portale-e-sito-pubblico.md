# Portale con i dati caricati e sito pubblico: piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** per l'11/12 il portale espositori mostra i dati del database e un sito pubblico permette di chiedere uno stand.

**Architecture:** tre endpoint in sola lettura sulle viste `portal.*` già esistenti; due endpoint senza accesso con un ruolo database ristretto (`arcade_public`) e una tabella nuova (`core.stand_request`). In Angular le sorgenti demo diventano chiamate HTTP e si aggiungono tre pagine sotto `/espositori`.

**Tech Stack:** Spring Boot 3.5, Java 25, JdbcClient, Flyway, Testcontainers, PostgreSQL 16, Angular 21, Vitest.

**Spec:** [2026-12-08-portale-dati-caricati-e-sito-pubblico-design.md](../specs/2026-12-08-portale-dati-caricati-e-sito-pubblico-design.md)

## Global Constraints

- Ramo di lavoro: `portale-e-sito-pubblico`, creato da `origin/BID`. Mai push su `BID`.
- Commit solo se Mattia li ha autorizzati. Mai `Co-Authored-By`, mai riferimenti a Claude. Mai push senza richiesta.
- Non modificare dati o password di `arcade-db`. La demo usa `arcade-demo`.
- Non toccare il ramo `Task-04`.
- Test e commenti in italiano, come il resto del repository. In `scripts/demo.ps1` testo senza accenti.
- Un valore mancante resta `null`, mai zero.
- L'identità dell'espositore viene solo dal token; query solo con parametri.
- Docker acceso per i test del backend. Prima di `mvnw`, in PowerShell:
  `New-Item -ItemType Directory -Force "$env:USERPROFILE\arcade-java" | Out-Null; $env:JAVA_TOOL_OPTIONS = '"-Djdk.net.unixdomain.tmpdir=' + "$env:USERPROFILE\arcade-java".Replace('\','/') + '"'`
- Test backend (da `backend/`): `.\mvnw.cmd -B test`. Test frontend (da `frontend/`): `npx ng test --watch=false`.
- **Soglia di rinuncia:** giovedì 10 alle 12. Se la parte 2 (Task 3–6) non va, le pagine restano con dati dichiarati demo e senza invio.

## Review Focus

1. Espositore senza contratti né visite: le pagine dicono "Nessun dato", non errore (Task 1).
2. Modulo con soli spazi o caratteri di controllo: `422` sui campi, mai `500` (Task 4).
3. Stand venduto tra la lettura e l'invio: messaggio chiaro, dati del modulo conservati (Task 4 e 6).
4. Indirizzo diretto a uno stand inesistente o non libero: messaggio con ritorno all'elenco, niente modulo (Task 6).
5. Stand di un padiglione senza prezzo: "su richiesta", mai `0 €` (Task 4 e 5).

---

### Task 1: Endpoint del portale

**Files:**
- Create: `backend/src/main/java/it/arcade/backend/api/PortalDataController.java`
- Create: `backend/src/test/java/it/arcade/backend/api/PortalDataApiTest.java`
- Create: `backend/src/test/resources/db/testdata/V902__test_portal_data.sql`
- Modify: `backend/src/main/java/it/arcade/backend/config/SecurityConfig.java`

**Interfaces:**
- Consumes: `ScopedDb.read(DbRole.PORTAL, exhibitorId, fn)`, `CurrentUser.from(jwt).exhibitorId()`, `ApiException.notFound`.
- Produces: `GET /portal/me/contracts`, `/portal/me/visits?editionId=`, `/portal/me/kpi`, con i campi di `PortalContract`, `PortalVisit`, `PortalKpi` di `docs/api/openapi.yaml`.

- [ ] **Step 1: ramo**

```powershell
git fetch origin; git switch -c portale-e-sito-pubblico origin/BID
```

- [ ] **Step 2: dati di prova** (`V902__test_portal_data.sql`)

Usa le edizioni 2024 e 2025 già presenti: `EditionsApiTest` conta 5 edizioni, non aggiungerne.

```sql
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
```

- [ ] **Step 3: test che falliscono** (`PortalDataApiTest.java`)

```java
package it.arcade.backend.api;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import it.arcade.backend.security.Role;
import it.arcade.backend.support.ApiTest;
import it.arcade.backend.support.Fixtures;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.ResultActions;

class PortalDataApiTest extends ApiTest {

    private static final List<String> PATHS =
            List.of("/portal/me/contracts", "/portal/me/visits", "/portal/me/kpi");

    private ResultActions as(String code, String path) throws Exception {
        return mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer(exhibitorId(code), Role.EXHIBITOR)))
                .andExpect(status().isOk());
    }

    @Test
    void i_contratti_sono_solo_i_propri_con_stand_e_pagamenti() throws Exception {
        as("ESP911", "/portal/me/contracts")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].contractNumber").value("T2025-911"))
                .andExpect(jsonPath("$[0].editionYear").value(2025))
                .andExpect(jsonPath("$[0].status").value("SIGNED"))
                .andExpect(jsonPath("$[0].signedOn").value("2025-09-01"))
                .andExpect(jsonPath("$[0].discountPct").value(0.1))
                .andExpect(jsonPath("$[0].netAmount").value(1800.0))
                .andExpect(jsonPath("$[0].isRenewal").value(false))
                .andExpect(jsonPath("$[0].stands").value("P3-Z91"))
                .andExpect(jsonPath("$[0].depositPaidOn").value("2025-09-10"))
                .andExpect(jsonPath("$[0].balanceDueOn").value("2025-11-19"))
                .andExpect(jsonPath("$[0].balancePaidOn").value(nullValue()))
                .andExpect(jsonPath("$[1].contractNumber").value("T2024-911"));
        as("ESP912", "/portal/me/contracts")
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].contractNumber").value("T2025-912"));
    }

    @Test
    void le_visite_sono_solo_dei_propri_stand() throws Exception {
        as("ESP911", "/portal/me/visits")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].standCode").value("P3-Z91"))
                .andExpect(jsonPath("$[0].visitDate").value("2025-12-19"))
                .andExpect(jsonPath("$[0].visitHour").value(10))
                .andExpect(jsonPath("$[0].visits").value(5))
                .andExpect(jsonPath("$[1].visits").value(7));
        as("ESP912", "/portal/me/visits")
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].visits").value(99));
    }

    @Test
    void le_visite_si_filtrano_per_edizione() throws Exception {
        as("ESP911", "/portal/me/visits?editionId=" + Fixtures.edition(2025))
                .andExpect(jsonPath("$.length()").value(2));
        as("ESP911", "/portal/me/visits?editionId=" + Fixtures.edition(2024))
                .andExpect(jsonPath("$.length()").value(0));
        as("ESP911", "/portal/me/visits?editionId=999999")
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void i_risultati_hanno_null_dove_il_dato_manca() throws Exception {
        as("ESP911", "/portal/me/kpi")
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].editionYear").value(2024))
                .andExpect(jsonPath("$[0].visits").value(nullValue()))
                .andExpect(jsonPath("$[0].prevYear").value(nullValue()))
                .andExpect(jsonPath("$[1].editionYear").value(2025))
                .andExpect(jsonPath("$[1].contractedNet").value(1800.0))
                .andExpect(jsonPath("$[1].sqm").value(16.0))
                .andExpect(jsonPath("$[1].visits").value(12))
                .andExpect(jsonPath("$[1].visitsPerSqm").value(0.75))
                .andExpect(jsonPath("$[1].prevYear").value(2024))
                .andExpect(jsonPath("$[1].contractedNetDeltaPct").value(80.0))
                .andExpect(jsonPath("$[1].visitsDeltaPct").value(nullValue()))
                .andExpect(jsonPath("$[1].revenuePerSqm").value(nullValue()));
    }

    @Test
    void senza_dati_le_liste_sono_vuote() throws Exception {
        for (String path : PATHS) {
            as("ESP913", path).andExpect(jsonPath("$.length()").value(0));
        }
    }

    @Test
    void senza_exhibitor_id_nel_token_risponde_404() throws Exception {
        for (String path : PATHS) {
            mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer(null, Role.EXHIBITOR)))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.code").value("PORTAL_PROFILE_NOT_FOUND"));
        }
    }

    @Test
    void lo_staff_e_chi_non_ha_token_non_entrano() throws Exception {
        for (String path : PATHS) {
            mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer(null, Role.ADMIN)))
                    .andExpect(status().isForbidden());
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
    }
}
```

- [ ] **Step 4: verificare che falliscano**

Run: `.\mvnw.cmd -B test -Dtest=PortalDataApiTest` — Expected: FAIL (403 invece di 200).

- [ ] **Step 5: controller** (`PortalDataController.java`)

```java
package it.arcade.backend.api;

import com.fasterxml.jackson.annotation.JsonProperty;
import it.arcade.backend.db.DbRole;
import it.arcade.backend.db.ScopedDb;
import it.arcade.backend.error.ApiException;
import it.arcade.backend.security.CurrentUser;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.function.Function;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Dati del portale. Le viste portal.* filtrano da sole sull'espositore della sessione
 * (core.current_exhibitor_id()), che viene SOLO dal token: nessun parametro del client lo cambia.
 */
@RestController
public class PortalDataController {

    public record PortalContract(int contractId, String contractNumber, int editionYear, String status,
                                 LocalDate signedOn, BigDecimal listAmount, BigDecimal discountPct,
                                 BigDecimal netAmount, @JsonProperty("isRenewal") boolean isRenewal, String stands,
                                 LocalDate depositDueOn, LocalDate depositPaidOn,
                                 LocalDate balanceDueOn, LocalDate balancePaidOn) {}

    public record PortalVisit(int editionYear, String standCode, LocalDate visitDate, int visitHour, int visits) {}

    public record PortalKpi(int editionYear, Integer contracts, BigDecimal contractedNet, BigDecimal sqm,
                            BigDecimal revenuePerSqm, Long visits, BigDecimal visitsPerSqm,
                            Integer leadsCollected, Integer leadsQualified, BigDecimal contractValuePerVisit,
                            Integer prevYear, BigDecimal contractedNetDeltaPct, BigDecimal visitsDeltaPct) {}

    private final ScopedDb db;

    public PortalDataController(ScopedDb db) {
        this.db = db;
    }

    @GetMapping("/portal/me/contracts")
    public List<PortalContract> contracts(@AuthenticationPrincipal Jwt jwt) {
        return forExhibitor(jwt, jdbc -> jdbc.sql("""
                        SELECT contract_id, contract_number, edition_year, status, signed_on, list_amount,
                               discount_pct, net_amount, is_renewal, stands, deposit_due_on, deposit_paid_on,
                               balance_due_on, balance_paid_on
                          FROM portal.v_my_contracts
                         ORDER BY edition_year DESC, contract_id""")
                .query((rs, n) -> new PortalContract(rs.getInt("contract_id"), rs.getString("contract_number"),
                        rs.getInt("edition_year"), rs.getString("status"), date(rs, "signed_on"),
                        rs.getBigDecimal("list_amount"), rs.getBigDecimal("discount_pct"),
                        rs.getBigDecimal("net_amount"), rs.getBoolean("is_renewal"), rs.getString("stands"),
                        date(rs, "deposit_due_on"), date(rs, "deposit_paid_on"),
                        date(rs, "balance_due_on"), date(rs, "balance_paid_on")))
                .list());
    }

    @GetMapping("/portal/me/visits")
    public List<PortalVisit> visits(@AuthenticationPrincipal Jwt jwt,
                                    @RequestParam(required = false) Integer editionId) {
        String filter = editionId == null ? ""
                : " WHERE edition_year = (SELECT year FROM core.edition WHERE edition_id = :edition)";
        return forExhibitor(jwt, jdbc -> {
            var statement = jdbc.sql("SELECT edition_year, stand_code, visit_date, visit_hour, visits "
                    + "FROM portal.v_my_visits_hourly" + filter
                    + " ORDER BY edition_year, stand_code, visit_date, visit_hour");
            if (editionId != null) {
                statement = statement.param("edition", editionId);
            }
            return statement.query((rs, n) -> new PortalVisit(rs.getInt("edition_year"), rs.getString("stand_code"),
                    date(rs, "visit_date"), rs.getInt("visit_hour"), rs.getInt("visits"))).list();
        });
    }

    @GetMapping("/portal/me/kpi")
    public List<PortalKpi> kpi(@AuthenticationPrincipal Jwt jwt) {
        return forExhibitor(jwt, jdbc -> jdbc.sql("""
                        SELECT edition_year, contracts, contracted_net, sqm, revenue_per_sqm, visits,
                               visits_per_sqm, leads_collected, leads_qualified, contract_value_per_visit,
                               prev_year, contracted_net_delta_pct, visits_delta_pct
                          FROM portal.v_my_kpi
                         ORDER BY edition_year""")
                .query((rs, n) -> new PortalKpi(rs.getInt("edition_year"), integer(rs, "contracts"),
                        rs.getBigDecimal("contracted_net"), rs.getBigDecimal("sqm"),
                        rs.getBigDecimal("revenue_per_sqm"), longValue(rs, "visits"),
                        rs.getBigDecimal("visits_per_sqm"), integer(rs, "leads_collected"),
                        integer(rs, "leads_qualified"), rs.getBigDecimal("contract_value_per_visit"),
                        integer(rs, "prev_year"), rs.getBigDecimal("contracted_net_delta_pct"),
                        rs.getBigDecimal("visits_delta_pct")))
                .list());
    }

    /** Sempre il ruolo PORTAL, anche se il token ha pure un ruolo staff. */
    private <T> List<T> forExhibitor(Jwt jwt, Function<JdbcClient, List<T>> query) {
        Integer exhibitorId = CurrentUser.from(jwt).exhibitorId();
        if (exhibitorId == null) {
            throw ApiException.notFound("PORTAL_PROFILE_NOT_FOUND", "Profilo espositore non trovato");
        }
        return db.read(DbRole.PORTAL, exhibitorId, query);
    }

    private static LocalDate date(ResultSet rs, String column) throws SQLException {
        return rs.getObject(column, LocalDate.class);
    }

    private static Integer integer(ResultSet rs, String column) throws SQLException {
        int value = rs.getInt(column);
        return rs.wasNull() ? null : value;
    }

    private static Long longValue(ResultSet rs, String column) throws SQLException {
        long value = rs.getLong(column);
        return rs.wasNull() ? null : value;
    }
}
```

In `SecurityConfig`, subito dopo la riga di `/portal/me`:

```java
                        .requestMatchers(HttpMethod.GET, "/portal/me/contracts", "/portal/me/visits",
                                "/portal/me/kpi").hasRole("EXHIBITOR")
```

- [ ] **Step 6: verificare**

Run: `.\mvnw.cmd -B test` — Expected: tutti i test PASS (107 precedenti più i nuovi).

- [ ] **Step 7: commit** (se autorizzato)

```powershell
git add backend docs/superpowers; git commit -m "BID-06: endpoint del portale per contratti, visite e risultati"
```

---

### Task 2: Il portale legge le API

**Files:**
- Modify: `frontend/src/app/data/sources.ts`, `data/aggregate.ts`, `pages/home-page.ts`, `pages/summary-page.ts`
- Test: `frontend/src/app/data/data.spec.ts`, `pages/home-page.spec.ts`, `pages/pages.spec.ts`

**Interfaces:**
- Consumes: gli endpoint del Task 1.
- Produces: `latestEdition(rows)` in `data/aggregate.ts`.

- [ ] **Step 1: test che falliscono**

In `data.spec.ts` sostituire il test "le sorgenti iniziali dichiarano di essere demo" (e importare `provideHttpClient`, `HttpTestingController`, `provideHttpClientTesting`):

```ts
  it('le sorgenti leggono le API del portale', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const server = TestBed.inject(HttpTestingController);
    for (const [token, path] of [[CONTRACTS, 'contracts'], [VISITS, 'visits'], [KPI, 'kpi']] as const) {
      const source = TestBed.inject<DataSource<unknown>>(token);
      expect(source.demo).toBe(false);
      source.load().subscribe();
      server.expectOne(`/api/v1/portal/me/${path}`).flush([]);
    }
    server.verify();
  });
```

In `home-page.spec.ts`:

```ts
  it('ultima edizione: salta quella che non ha ancora visite', async () => {
    const future = { ...DEMO_KPI[1], editionYear: 2026, visits: null, visitsDeltaPct: null, prevYear: 2025 };
    const { part } = await render({ kpi: source([...DEMO_KPI, future]) });
    expect(part('ultima-edizione')).toContain('Ultima edizione (2025)');
    expect(part('ultima-edizione')).toContain('301');
  });
```

In `pages.spec.ts`:

```ts
  it('Riepilogo: i riquadri saltano l’edizione senza visite, la tabella la mostra', async () => {
    const future = { ...DEMO_KPI[1], editionYear: 2026, visits: null, visitsDeltaPct: null, prevYear: 2025 };
    const { element, text } = await render(SummaryPage, { kpi: source([...DEMO_KPI, future]) });
    expect(text()).toContain('Edizione 2025');
    expect(element.querySelectorAll('tbody tr').length).toBe(3);
  });
```

- [ ] **Step 2:** `npx ng test --watch=false` — Expected: FAIL sui tre test nuovi.

- [ ] **Step 3: implementazione**

`sources.ts` (sostituisce tutto il file):

```ts
import { HttpClient } from '@angular/common/http';
import { InjectionToken, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../auth/auth.interceptor';
import { PortalContract, PortalKpi, PortalVisit } from './models';

/** demo = true fa comparire l'etichetta "dati demo" sulle pagine. */
export interface DataSource<T> {
  readonly demo: boolean;
  load(): Observable<T[]>;
}

/** Da chiamare dentro una factory: usa il contesto di injection. */
function apiSource<T>(path: string): DataSource<T> {
  const http = inject(HttpClient);
  return { demo: false, load: () => http.get<T[]>(`${API}/portal/me/${path}`) };
}

export const CONTRACTS = new InjectionToken<DataSource<PortalContract>>('contratti', {
  providedIn: 'root', factory: () => apiSource<PortalContract>('contracts'),
});
export const VISITS = new InjectionToken<DataSource<PortalVisit>>('visite', {
  providedIn: 'root', factory: () => apiSource<PortalVisit>('visits'),
});
export const KPI = new InjectionToken<DataSource<PortalKpi>>('risultati', {
  providedIn: 'root', factory: () => apiSource<PortalKpi>('kpi'),
});
```

In `aggregate.ts`:

```ts
/** L'edizione più recente che ha le visite; se nessuna le ha, la più recente. */
export function latestEdition<T extends { editionYear: number; visits: number | null }>(rows: T[]): T | undefined {
  const newestFirst = [...rows].sort((a, b) => b.editionYear - a.editionYear);
  return newestFirst.find((r) => r.visits !== null) ?? newestFirst[0];
}
```

`home-page.ts`: importare `latestEdition` da `../data/aggregate` e sostituire `latest`:

```ts
  readonly latest = computed(() => {
    const state = this.kpi.state();
    return state.kind === 'ready' ? latestEdition(state.rows) : undefined;
  });
```

`summary-page.ts`: importare `latestEdition` e sostituire:

```ts
  readonly latest = computed(() => latestEdition(this.rows()));
```

In `data/demo-data.ts` la prima riga di commento diventa: `// DATI INVENTATI, usati solo dai test: non descrivono nessun espositore reale.`

- [ ] **Step 4:** `npx ng test --watch=false` — Expected: PASS. Poi `npx ng build` — Expected: nessun errore.

- [ ] **Step 5: prova nel browser (fine parte 1)**

Dalla radice: `.\scripts\demo.ps1 ferma`, `.\scripts\demo.ps1 avvia`, `.\scripts\demo.ps1 contratto`. Accedere su `http://localhost:4200/accesso` con ID 136. Controllare:
- Home: nessuna etichetta "dati demo"; "Il tuo stand (2026)"; "Ultima edizione" con le visite del 2025.
- Riepilogo, Visite, Contratto: numeri presenti, nessun errore in console.
- Con un secondo ID espositore i dati cambiano.

Confrontare un contratto e il totale visite 2025 con una query su `arcade-demo`.

- [ ] **Step 6: commit** (se autorizzato) — `BID-06: il portale legge contratti, visite e risultati dal backend`

---

### Task 3: Tabella delle richieste e ruolo pubblico

**Files:**
- Create: `database/migrations/V17__stand_request.sql`
- Create: `backend/src/test/java/it/arcade/backend/db/StandRequestSchemaTest.java`
- Modify: `backend/src/test/resources/db/testdata/V900__test_backend_role_and_data.sql`, `backend/src/test/java/it/arcade/backend/config/BaselineExistingSchemaStrategyTest.java`, `backend/src/main/java/it/arcade/backend/db/DbRole.java`, `db/ScopedDb.java`, `backend/scripts/crea-ruolo-backend.sql`

**Interfaces:**
- Produces: tabella `core.stand_request`; `DbRole.PUBLIC`; `ScopedDb.writePublic(Function<JdbcClient,T>)`.

- [ ] **Step 1: test che fallisce**

```java
package it.arcade.backend.db;

import static org.assertj.core.api.Assertions.assertThat;

import it.arcade.backend.support.ApiTest;
import it.arcade.backend.support.PostgresSupport;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class StandRequestSchemaTest extends ApiTest {

    private final JdbcTemplate owner = PostgresSupport.owner();

    private boolean puo(String ruolo, String tabella, String permesso) {
        return owner.queryForObject("SELECT has_table_privilege(?, ?, ?)", Boolean.class, ruolo, tabella, permesso);
    }

    @Test
    void il_ruolo_pubblico_inserisce_ma_non_rilegge_le_richieste() {
        assertThat(puo("arcade_public", "core.stand_request", "INSERT")).isTrue();
        for (String permesso : List.of("SELECT", "UPDATE", "DELETE")) {
            assertThat(puo("arcade_public", "core.stand_request", permesso)).as(permesso).isFalse();
        }
        assertThat(owner.queryForObject(
                "SELECT has_column_privilege('arcade_public', 'core.stand_request', 'request_number', 'SELECT')",
                Boolean.class)).isTrue();
        assertThat(owner.queryForObject(
                "SELECT has_column_privilege('arcade_public', 'core.stand_request', 'email', 'SELECT')",
                Boolean.class)).isFalse();
    }

    @Test
    void il_ruolo_pubblico_non_vede_i_dati_riservati() {
        for (String tabella : List.of("core.exhibitor", "core.exhibitor_contact", "core.contract", "core.payment",
                "core.quote", "core.app_user", "core.app_session")) {
            assertThat(puo("arcade_public", tabella, "SELECT")).as(tabella).isFalse();
        }
        assertThat(puo("arcade_public", "core.stand_edition", "UPDATE")).isFalse();
    }

    @Test
    void lo_staff_puo_solo_leggere_le_richieste() {
        assertThat(puo("arcade_app", "core.stand_request", "SELECT")).isTrue();
        for (String permesso : List.of("INSERT", "UPDATE", "DELETE")) {
            assertThat(puo("arcade_app", "core.stand_request", permesso)).as(permesso).isFalse();
        }
        for (String ruolo : List.of("arcade_portal", "arcade_etl", "arcade_bi")) {
            assertThat(puo(ruolo, "core.stand_request", "SELECT")).as(ruolo).isFalse();
        }
    }

    @Test
    void la_migrazione_si_puo_rieseguire() throws Exception {
        String sql = Files.readString(Path.of("../database/migrations/V17__stand_request.sql"));
        owner.execute(sql);
        owner.execute(sql);
    }
}
```

- [ ] **Step 2:** `.\mvnw.cmd -B test -Dtest=StandRequestSchemaTest` — Expected: FAIL (`role "arcade_public" does not exist`).

- [ ] **Step 3: migrazione**

```sql
-- Richieste di stand dal sito pubblico. Ripetibile: Docker la esegue su un volume nuovo e Flyway puo' rieseguirla.
-- La richiesta NON blocca lo stand e non crea espositori, preventivi o utenti.
CREATE TABLE IF NOT EXISTS core.stand_request (
    request_id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_number   text GENERATED ALWAYS AS ('RIC-' || lpad(request_id::text, 8, '0')) STORED,
    edition_id       smallint NOT NULL,
    stand_edition_id integer  NOT NULL,
    company_name     text     NOT NULL CHECK (length(company_name) BETWEEN 1 AND 200),
    vat_number       text     NOT NULL CHECK (vat_number ~ '^[0-9A-Z]{8,14}$'),
    category_id      smallint NOT NULL REFERENCES core.exhibitor_category,
    city             text     NOT NULL CHECK (length(city) BETWEEN 1 AND 100),
    contact_name     text     NOT NULL CHECK (length(contact_name) BETWEEN 1 AND 100),
    email            text     NOT NULL CHECK (length(email) <= 200),
    created_at       timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (stand_edition_id, edition_id) REFERENCES core.stand_edition (stand_edition_id, edition_id)
);

-- Ruolo del sito senza accesso: legge il catalogo e inserisce richieste, nient'altro.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'arcade_public') THEN
    CREATE ROLE arcade_public NOLOGIN;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'arcade_backend') THEN
    GRANT arcade_public TO arcade_backend;
  END IF;
END $$;

-- I permessi predefiniti dello schema core vanno tolti; lo staff (e quindi il BAD) puo' solo leggere.
REVOKE ALL ON core.stand_request FROM PUBLIC, arcade_app, arcade_portal, arcade_etl, arcade_bi;
GRANT SELECT ON core.stand_request TO arcade_app;

GRANT USAGE ON SCHEMA core TO arcade_public;
GRANT SELECT ON core.edition, core.pavilion, core.stand, core.stand_edition, core.price_list, core.price_item,
                core.exhibitor_category TO arcade_public;
GRANT INSERT ON core.stand_request TO arcade_public;
GRANT SELECT (request_number) ON core.stand_request TO arcade_public;
```

- [ ] **Step 4: collegamenti**

`V900`: la riga del ruolo diventa `... IN ROLE arcade_app, arcade_portal, arcade_session, arcade_public;`

`BaselineExistingSchemaStrategyTest`: `"16"` → `"17"` (tre punti); `hasSize(7)` → `hasSize(8)`; `hasSize(3)` → `hasSize(4)` (due punti); nei commenti aggiungere `+ V17`.

`DbRole`: aggiungere `PUBLIC("arcade_public")` dopo `SESSION("arcade_session")` (spostando il `;`).

`ScopedDb`, dopo `writeSessions`:

```java
    /** Sito senza accesso: ruolo che legge il catalogo e inserisce richieste. */
    public <T> T writePublic(Function<JdbcClient, T> work) {
        return writeAs(DbRole.PUBLIC, work);
    }
```

`backend/scripts/crea-ruolo-backend.sql`: leggere il file e aggiungere `arcade_public` dove concede `arcade_session`, nello stesso modo.

- [ ] **Step 5:** `.\mvnw.cmd -B test` — Expected: PASS.

- [ ] **Step 6: commit** (se autorizzato) — `Sito pubblico: tabella delle richieste e ruolo database ristretto`

---

### Task 4: Endpoint pubblici

**Files:**
- Create: `backend/src/main/java/it/arcade/backend/site/SaleEdition.java`, `site/StandCatalogController.java`, `site/StandRequestController.java`
- Create: `backend/src/test/java/it/arcade/backend/site/PublicSiteApiTest.java`
- Modify: `backend/src/main/java/it/arcade/backend/config/SecurityConfig.java`

**Interfaces:**
- Consumes: `ScopedDb.read(DbRole.PUBLIC, null, fn)`, `ScopedDb.writePublic`, `PriceListRepository.load(jdbc, editionId)`, `PricingCalculator.calculate`.
- Produces:
  `GET /public/stands` → `{editionYear, pavilions:[{code,name,pricePerSqm}], categories:[{categoryId,name}], stands:[{standCode,pavilionCode,sqm,positionType,indicativePrice}]}`;
  `POST /public/stand-requests` `{standCode,companyName,vatNumber,categoryId,city,contactName,email,privacyAccepted}` → `201 {requestNumber}`.

- [ ] **Step 1: test che falliscono**

Nel database di prova sono `SALES_OPEN` il 2026 (senza listino), il 2098 e il 2099: il catalogo deve scegliere il 2098.

```java
package it.arcade.backend.site;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import it.arcade.backend.support.ApiTest;
import it.arcade.backend.support.Fixtures;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class PublicSiteApiTest extends ApiTest {

    @Autowired ObjectMapper json;

    private static String code(int standEditionId) {
        return Fixtures.owner().queryForObject("""
                SELECT s.stand_code FROM core.stand_edition se JOIN core.stand s USING (stand_id)
                 WHERE se.stand_edition_id = ?""", String.class, standEditionId);
    }

    private JsonNode catalog() throws Exception {
        return json.readTree(mvc.perform(get("/public/stands")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    private static JsonNode stand(JsonNode catalog, String code) {
        for (JsonNode s : catalog.get("stands")) {
            if (code.equals(s.get("standCode").asText())) {
                return s;
            }
        }
        return null;
    }

    private Map<String, Object> request(String standCode) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("standCode", standCode);
        body.put("companyName", "  Prova Giochi Srl ");
        body.put("vatNumber", "it 000 000 00999");
        body.put("categoryId", Fixtures.owner().queryForObject(
                "SELECT category_id FROM core.exhibitor_category WHERE name = 'Categoria di prova'", Integer.class));
        body.put("city", "Milano");
        body.put("contactName", "Persona Inventata");
        body.put("email", "referente@esempio.test");
        body.put("privacyAccepted", true);
        return body;
    }

    private ResultActions send(Map<String, Object> body) throws Exception {
        return mvc.perform(post("/public/stand-requests").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)));
    }

    private static int requests() {
        return Fixtures.owner().queryForObject("SELECT count(*) FROM core.stand_request", Integer.class);
    }

    @Test
    void il_catalogo_mostra_gli_stand_liberi_con_il_prezzo_del_preventivo() throws Exception {
        String angolo = code(Fixtures.newStand(2098, "P1", "40", "ANGOLO"));
        String linea = code(Fixtures.newStand(2098, "P2", "10", "LINEA"));
        String senzaPrezzo = code(Fixtures.newStand(2098, "P3", "8", "LINEA"));

        JsonNode catalog = catalog();

        assertThat(catalog.get("editionYear").asInt()).isEqualTo(2098);
        assertThat(stand(catalog, angolo).get("indicativePrice").decimalValue()).isEqualByComparingTo("4400");
        assertThat(stand(catalog, linea).get("indicativePrice").decimalValue()).isEqualByComparingTo("800");
        assertThat(stand(catalog, senzaPrezzo).get("indicativePrice").isNull()).isTrue();
        assertThat(stand(catalog, angolo).get("pavilionCode").asText()).isEqualTo("P1");
        assertThat(catalog.get("pavilions").get(0).get("pricePerSqm").decimalValue()).isEqualByComparingTo("100");
        assertThat(catalog.get("pavilions").get(2).get("pricePerSqm").isNull()).isTrue();
        assertThat(catalog.get("categories").size()).isPositive();
    }

    @Test
    void il_catalogo_non_contiene_stand_occupati_ne_dati_di_espositori() throws Exception {
        int venduto = Fixtures.newStand(2098, "P1", "12", "LINEA");
        Fixtures.owner().update(
                "UPDATE core.stand_edition SET commercial_status = 'SOLD' WHERE stand_edition_id = ?", venduto);

        JsonNode catalog = catalog();

        assertThat(stand(catalog, code(venduto))).isNull();
        assertThat(catalog.toString()).doesNotContain("Alfa Srl", "ESP901", "IT00000000901");
    }

    @Test
    void una_richiesta_valida_viene_salvata_e_risponde_solo_il_numero() throws Exception {
        int standEditionId = Fixtures.newStand(2098, "P1", "20", "LINEA");

        String answer = send(request(code(standEditionId))).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode node = json.readTree(answer);
        assertThat(node.size()).isEqualTo(1);
        String number = node.get("requestNumber").asText();
        assertThat(number).matches("RIC-\\d{8}");
        Map<String, Object> saved = Fixtures.owner().queryForMap(
                "SELECT * FROM core.stand_request WHERE request_number = ?", number);
        assertThat(saved.get("company_name")).isEqualTo("Prova Giochi Srl");
        assertThat(saved.get("vat_number")).isEqualTo("IT00000000999");
        assertThat(saved.get("stand_edition_id")).isEqualTo(standEditionId);
        assertThat(Fixtures.owner().queryForObject(
                "SELECT commercial_status FROM core.stand_edition WHERE stand_edition_id = ?",
                String.class, standEditionId)).isEqualTo("AVAILABLE");
    }

    @Test
    void una_partita_iva_gia_in_anagrafica_risponde_come_le_altre() throws Exception {
        Map<String, Object> body = request(code(Fixtures.newStand(2098, "P1", "20", "LINEA")));
        body.put("vatNumber", "IT00000000901");

        send(body).andExpect(status().isCreated()).andExpect(jsonPath("$.requestNumber").exists());
    }

    @Test
    void i_campi_non_validi_sono_segnalati_e_non_si_salva_nulla() throws Exception {
        String standCode = code(Fixtures.newStand(2098, "P1", "20", "LINEA"));
        List<Map.Entry<String, Object>> cases = new ArrayList<>(List.of(
                Map.entry("companyName", "   "),
                Map.entry("companyName", "Nome\u0000Rotto"),
                Map.entry("companyName", "x".repeat(201)),
                Map.entry("vatNumber", "123"),
                Map.entry("categoryId", 30000),
                Map.entry("city", ""),
                Map.entry("contactName", "A\nB"),
                Map.entry("email", "senza-chiocciola"),
                Map.entry("privacyAccepted", false)));
        int before = requests();

        for (Map.Entry<String, Object> wrong : cases) {
            Map<String, Object> body = request(standCode);
            body.put(wrong.getKey(), wrong.getValue());
            send(body).andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                    .andExpect(jsonPath("$.errors[0].field").value(wrong.getKey()));
        }
        send(Map.of()).andExpect(status().isUnprocessableEntity());
        assertThat(requests()).isEqualTo(before);
    }

    @Test
    void uno_stand_venduto_o_inesistente_e_rifiutato() throws Exception {
        int venduto = Fixtures.newStand(2098, "P1", "12", "LINEA");
        Fixtures.owner().update(
                "UPDATE core.stand_edition SET commercial_status = 'SOLD' WHERE stand_edition_id = ?", venduto);
        int before = requests();

        for (String standCode : List.of(code(venduto), "P9-Z99", "abc\u0000")) {
            send(request(standCode)).andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("STAND_NOT_SELLABLE"));
        }
        assertThat(requests()).isEqualTo(before);
    }

    @Test
    void senza_token_si_aprono_solo_i_due_indirizzi_pubblici() throws Exception {
        mvc.perform(get("/public/stand-requests")).andExpect(status().isUnauthorized());
        mvc.perform(post("/public/stands")).andExpect(status().isUnauthorized());
        mvc.perform(get("/public/altro")).andExpect(status().isUnauthorized());
        mvc.perform(get("/editions")).andExpect(status().isUnauthorized());
    }
}
```

- [ ] **Step 2:** `.\mvnw.cmd -B test -Dtest=PublicSiteApiTest` — Expected: FAIL (401).

- [ ] **Step 3: implementazione**

`SaleEdition.java`:

```java
package it.arcade.backend.site;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;

/** L'edizione in vendita sul sito: la prima SALES_OPEN con un listino pubblicato. */
record SaleEdition(int editionId, int year) {

    static Optional<SaleEdition> find(JdbcClient jdbc) {
        return jdbc.sql("""
                        SELECT e.edition_id, e.year
                          FROM core.edition e
                          JOIN core.price_list pl ON pl.edition_id = e.edition_id AND pl.status = 'PUBLISHED'
                         WHERE e.status = 'SALES_OPEN'
                         ORDER BY e.year
                         LIMIT 1""")
                .query((rs, n) -> new SaleEdition(rs.getInt("edition_id"), rs.getInt("year")))
                .optional();
    }
}
```

`StandCatalogController.java`:

```java
package it.arcade.backend.site;

import it.arcade.backend.commercial.PriceListRepository;
import it.arcade.backend.commercial.PricingCalculator;
import it.arcade.backend.commercial.PricingCalculator.PriceItem;
import it.arcade.backend.commercial.PricingCalculator.StandInfo;
import it.arcade.backend.commercial.dto.QuoteLineInput;
import it.arcade.backend.db.DbRole;
import it.arcade.backend.db.ScopedDb;
import it.arcade.backend.error.ApiException;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Catalogo senza accesso: solo stand liberi, nessun dato di espositori. */
@RestController
public class StandCatalogController {

    public record Pavilion(String code, String name, BigDecimal pricePerSqm) {}

    public record Category(int categoryId, String name) {}

    public record Stand(String standCode, String pavilionCode, BigDecimal sqm, String positionType,
                        BigDecimal indicativePrice) {}

    public record Catalog(Integer editionYear, List<Pavilion> pavilions, List<Category> categories,
                          List<Stand> stands) {}

    private record Row(StandInfo info, String pavilionCode) {}

    private final ScopedDb db;
    private final PriceListRepository priceLists;

    public StandCatalogController(ScopedDb db, PriceListRepository priceLists) {
        this.db = db;
        this.priceLists = priceLists;
    }

    @GetMapping("/public/stands")
    public Catalog catalog() {
        return db.read(DbRole.PUBLIC, null, jdbc -> {
            Optional<SaleEdition> sale = SaleEdition.find(jdbc);
            if (sale.isEmpty()) {
                return new Catalog(null, List.of(), List.of(), List.of());
            }
            Map<Integer, PriceItem> items = priceLists.load(jdbc, sale.get().editionId()).orElseThrow().items();
            return new Catalog(sale.get().year(), pavilions(jdbc, items), categories(jdbc),
                    stands(jdbc, sale.get().editionId(), items));
        });
    }

    private static Optional<PriceItem> space(Map<Integer, PriceItem> items, int pavilionId) {
        return items.values().stream()
                .filter(i -> "SPACE".equals(i.itemType()) && Objects.equals(i.pavilionId(), pavilionId))
                .findFirst();
    }

    /** Stessa regola dei preventivi. Senza prezzo (o maggiorazione) nel listino: null, mai zero. */
    private static BigDecimal price(StandInfo stand, Map<Integer, PriceItem> items) {
        Optional<PriceItem> space = space(items, stand.pavilionId());
        if (space.isEmpty()) {
            return null;
        }
        try {
            QuoteLineInput line = new QuoteLineInput(space.get().priceItemId(), stand.standEditionId(),
                    BigDecimal.ONE, null);
            return PricingCalculator.calculate(List.of(line), items, Map.of(stand.standEditionId(), stand),
                    BigDecimal.ZERO).listAmount();
        } catch (ApiException e) {
            return null;
        }
    }

    private static List<Pavilion> pavilions(JdbcClient jdbc, Map<Integer, PriceItem> items) {
        return jdbc.sql("SELECT pavilion_id, code, name FROM core.pavilion ORDER BY code")
                .query((rs, n) -> new Pavilion(rs.getString("code"), rs.getString("name"),
                        space(items, rs.getInt("pavilion_id")).map(PriceItem::unitPrice).orElse(null)))
                .list();
    }

    private static List<Category> categories(JdbcClient jdbc) {
        return jdbc.sql("SELECT category_id, name FROM core.exhibitor_category ORDER BY name")
                .query((rs, n) -> new Category(rs.getInt("category_id"), rs.getString("name")))
                .list();
    }

    private static List<Stand> stands(JdbcClient jdbc, int editionId, Map<Integer, PriceItem> items) {
        return jdbc.sql("""
                        SELECT se.stand_edition_id, s.stand_code, s.pavilion_id, p.code AS pavilion_code,
                               s.sqm, s.position_type
                          FROM core.stand_edition se
                          JOIN core.stand s ON s.stand_id = se.stand_id
                          JOIN core.pavilion p ON p.pavilion_id = s.pavilion_id
                         WHERE se.edition_id = :edition AND se.commercial_status = 'AVAILABLE'
                         ORDER BY s.stand_code""")
                .param("edition", editionId)
                .query((rs, n) -> new Row(new StandInfo(rs.getInt("stand_edition_id"), rs.getString("stand_code"),
                        rs.getInt("pavilion_id"), rs.getBigDecimal("sqm"), rs.getString("position_type")),
                        rs.getString("pavilion_code")))
                .list().stream()
                .map(r -> new Stand(r.info().standCode(), r.pavilionCode(), r.info().sqm(), r.info().positionType(),
                        price(r.info(), items)))
                .toList();
    }
}
```

`StandRequestController.java`:

```java
package it.arcade.backend.site;

import it.arcade.backend.db.ScopedDb;
import it.arcade.backend.error.ApiException;
import it.arcade.backend.error.ValidationErrors;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Richiesta di uno stand senza accesso. Non blocca lo stand, non crea anagrafiche e non dice
 * se la partita IVA e' gia' presente. Nessun limite al numero di invii: non pubblicare cosi'.
 */
@RestController
public class StandRequestController {

    public record StandRequestInput(String standCode, String companyName, String vatNumber, Integer categoryId,
                                    String city, String contactName, String email, Boolean privacyAccepted) {}

    public record StandRequestCreated(String requestNumber) {}

    private static final Pattern STAND_CODE = Pattern.compile("P[0-9]+-[A-Z][0-9]{2}");
    private static final Pattern VAT = Pattern.compile("[0-9A-Z]{8,14}");
    private static final Pattern EMAIL = Pattern.compile("[^@\\s]+@[^@\\s]+\\.[^@\\s]+");

    private record Target(int editionId, int standEditionId) {}

    private final ScopedDb db;

    public StandRequestController(ScopedDb db) {
        this.db = db;
    }

    @PostMapping("/public/stand-requests")
    public ResponseEntity<StandRequestCreated> create(@RequestBody StandRequestInput input) {
        return ResponseEntity.status(HttpStatus.CREATED).body(db.writePublic(jdbc -> {
            ValidationErrors errors = new ValidationErrors();
            String company = text(errors, "companyName", input.companyName(), 200);
            String vat = input.vatNumber() == null ? ""
                    : input.vatNumber().replaceAll("\\s", "").toUpperCase(Locale.ROOT);
            if (!VAT.matcher(vat).matches()) {
                errors.add("vatNumber", "da 8 a 14 lettere o cifre");
            }
            boolean category = input.categoryId() != null && jdbc.sql(
                            "SELECT count(*) FROM core.exhibitor_category WHERE category_id = :id")
                    .param("id", input.categoryId()).query(Integer.class).single() == 1;
            if (!category) {
                errors.add("categoryId", "scegli una categoria");
            }
            String city = text(errors, "city", input.city(), 100);
            String contact = text(errors, "contactName", input.contactName(), 100);
            String email = text(errors, "email", input.email(), 200);
            if (!email.isEmpty() && !EMAIL.matcher(email).matches()) {
                errors.add("email", "indirizzo non valido");
            }
            if (!Boolean.TRUE.equals(input.privacyAccepted())) {
                errors.add("privacyAccepted", "presa visione obbligatoria");
            }
            errors.throwIfAny();

            String code = Optional.ofNullable(input.standCode()).orElse("");
            Optional<Target> target = !STAND_CODE.matcher(code).matches() ? Optional.empty()
                    : SaleEdition.find(jdbc).flatMap(sale -> jdbc.sql("""
                                    SELECT se.stand_edition_id
                                      FROM core.stand_edition se
                                      JOIN core.stand s ON s.stand_id = se.stand_id
                                     WHERE se.edition_id = :edition AND s.stand_code = :code
                                       AND se.commercial_status = 'AVAILABLE'""")
                            .param("edition", sale.editionId())
                            .param("code", code)
                            .query(Integer.class)
                            .optional()
                            .map(id -> new Target(sale.editionId(), id)));
            Target stand = target.orElseThrow(() ->
                    ApiException.unprocessable("STAND_NOT_SELLABLE", "Lo stand non è disponibile"));

            return jdbc.sql("""
                            INSERT INTO core.stand_request (edition_id, stand_edition_id, company_name, vat_number,
                                category_id, city, contact_name, email)
                            VALUES (:edition, :stand, :company, :vat, :category, :city, :contact, :email)
                            RETURNING request_number""")
                    .param("edition", stand.editionId())
                    .param("stand", stand.standEditionId())
                    .param("company", company)
                    .param("vat", vat)
                    .param("category", input.categoryId())
                    .param("city", city)
                    .param("contact", contact)
                    .param("email", email)
                    .query((rs, n) -> new StandRequestCreated(rs.getString(1)))
                    .single();
        }));
    }

    /** Testo obbligatorio, senza spazi ai bordi ne' caratteri di controllo. Restituisce "" se non valido. */
    private static String text(ValidationErrors errors, String field, String value, int max) {
        String clean = value == null ? "" : value.strip();
        String problem = clean.isEmpty() ? "obbligatorio"
                : clean.length() > max ? "al massimo " + max + " caratteri"
                : clean.chars().anyMatch(Character::isISOControl) ? "contiene caratteri non ammessi"
                : null;
        if (problem == null) {
            return clean;
        }
        errors.add(field, problem);
        return "";
    }
}
```

In `SecurityConfig`, dopo la riga `permitAll()` di `/health`:

```java
                        .requestMatchers(HttpMethod.GET, "/public/stands").permitAll()
                        .requestMatchers(HttpMethod.POST, "/public/stand-requests").permitAll()
```

- [ ] **Step 4:** `.\mvnw.cmd -B test` — Expected: PASS.

- [ ] **Step 5: commit** (se autorizzato) — `Sito pubblico: catalogo degli stand e invio della richiesta`

---

### Task 5: Pagine pubbliche di presentazione e catalogo

**Files:**
- Create: `frontend/src/app/public/public-api.ts`, `public/catalog-filter.ts`, `public/public-shell.ts`, `public/landing-page.ts`, `public/catalog-page.ts`, `public/public.spec.ts`
- Modify: `frontend/src/app/app.routes.ts`, `auth/auth.interceptor.ts`, `auth/login-page.ts`, `src/styles.css`

**Interfaces:**
- Consumes: `GET /api/v1/public/stands` (Task 4).
- Produces: `PublicApi.catalog()`, `PublicApi.send(request)`, `loadCatalog()` → `{state, reload}`, tipi `Catalog`, `CatalogStand`, `StandRequest`; `POSITIONS`.

- [ ] **Step 1: test che falliscono** (`public.spec.ts`)

```ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { authInterceptor } from '../auth/auth.interceptor';
import { SessionStore, exhibitorUser } from '../auth/session.store';
import { filterStands } from './catalog-filter';
import { CatalogPage } from './catalog-page';
import { LandingPage } from './landing-page';
import { Catalog } from './public-api';

const catalog: Catalog = {
  editionYear: 2026,
  pavilions: [{ code: 'P1', name: 'Console & PC', pricePerSqm: 190 }, { code: 'P3', name: 'Indie', pricePerSqm: null }],
  categories: [{ categoryId: 4, name: 'Publisher' }],
  stands: [
    { standCode: 'P1-A01', pavilionCode: 'P1', sqm: 18, positionType: 'LINEA', indicativePrice: 3420 },
    { standCode: 'P1-A02', pavilionCode: 'P1', sqm: 144, positionType: 'ISOLA', indicativePrice: 34200 },
    { standCode: 'P3-B01', pavilionCode: 'P3', sqm: 4, positionType: 'ANGOLO', indicativePrice: null },
  ],
};

const none = { pavilion: '', position: '', minSqm: null, maxSqm: null };

function setup() {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
  });
  return TestBed.inject(HttpTestingController);
}

async function render(page: Type<unknown>) {
  const server = setup();
  const fixture = TestBed.createComponent(page);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const text = () => element.textContent!.replace(/\s+/g, ' ');
  return { server, fixture, element, text };
}

describe('sito pubblico', () => {
  it('filtra per padiglione, posizione e metri quadrati', () => {
    const codes = (f: Partial<typeof none>) => filterStands(catalog.stands, { ...none, ...f }).map((s) => s.standCode);
    expect(codes({})).toEqual(['P1-A01', 'P1-A02', 'P3-B01']);
    expect(codes({ pavilion: 'P1' })).toEqual(['P1-A01', 'P1-A02']);
    expect(codes({ position: 'ISOLA' })).toEqual(['P1-A02']);
    expect(codes({ minSqm: 18, maxSqm: 18 })).toEqual(['P1-A01']);
  });

  it('le richieste pubbliche partono senza sessione e senza token, anche per chi è entrato', () => {
    const server = setup();
    const http = TestBed.inject(HttpClient);
    http.get('/api/v1/public/stands').subscribe();
    expect(server.expectOne('/api/v1/public/stands').request.headers.has('Authorization')).toBe(false);
    TestBed.inject(SessionStore).start('t', exhibitorUser(7));
    http.get('/api/v1/public/stands').subscribe();
    expect(server.expectOne('/api/v1/public/stands').request.headers.has('Authorization')).toBe(false);
  });

  it('presentazione: padiglioni con il prezzo, "su richiesta" se manca', async () => {
    const { server, fixture, text, element } = await render(LandingPage);
    server.expectOne('/api/v1/public/stands').flush(catalog);
    await fixture.whenStable();
    expect(text()).toContain('2026');
    expect(text()).toContain('Console & PC');
    expect(text()).toContain('su richiesta');
    expect(text()).not.toMatch(/(^|\D)0,00/); // nessun prezzo a zero ("190,00" va bene)
    expect(element.querySelector('a[href="/espositori/stand"]')).not.toBeNull();
  });

  it('catalogo: righe, collegamento alla richiesta e filtro', async () => {
    const { server, fixture, text, element } = await render(CatalogPage);
    server.expectOne('/api/v1/public/stands').flush(catalog);
    await fixture.whenStable();
    expect(element.querySelectorAll('tbody tr').length).toBe(3);
    expect(element.querySelector('a[href="/espositori/richiesta/P1-A01"]')).not.toBeNull();
    expect(text()).toContain('su richiesta');
    const select = element.querySelector<HTMLSelectElement>('select[name="pavilion"]')!;
    select.value = 'P3';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(element.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('catalogo non raggiungibile: errore con Riprova', async () => {
    const { server, fixture, text, element } = await render(CatalogPage);
    server.expectOne('/api/v1/public/stands').flush(null, { status: 503, statusText: 'Down' });
    await fixture.whenStable();
    expect(text()).toContain('Riprova');
    element.querySelector('button')!.click();
    server.expectOne('/api/v1/public/stands').flush(catalog);
    await fixture.whenStable();
    expect(element.querySelectorAll('tbody tr').length).toBe(3);
  });
});
```

- [ ] **Step 2:** `npx ng test --watch=false` — Expected: FAIL (moduli mancanti).

- [ ] **Step 3: implementazione**

`public-api.ts`:

```ts
import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { API } from '../auth/auth.interceptor';

export type PositionType = 'LINEA' | 'ANGOLO' | 'PENISOLA' | 'ISOLA';

export interface CatalogPavilion { code: string; name: string; pricePerSqm: number | null; }
export interface Category { categoryId: number; name: string; }
export interface CatalogStand {
  standCode: string;
  pavilionCode: string;
  sqm: number;
  positionType: PositionType;
  indicativePrice: number | null;
}
export interface Catalog {
  editionYear: number | null;
  pavilions: CatalogPavilion[];
  categories: Category[];
  stands: CatalogStand[];
}
export interface StandRequest {
  standCode: string;
  companyName: string;
  vatNumber: string;
  categoryId: number | null;
  city: string;
  contactName: string;
  email: string;
  privacyAccepted: boolean;
}

@Injectable({ providedIn: 'root' })
export class PublicApi {
  private readonly http = inject(HttpClient);

  catalog() {
    return this.http.get<Catalog>(`${API}/public/stands`);
  }

  send(request: StandRequest) {
    return this.http.post<{ requestNumber: string }>(`${API}/public/stand-requests`, request);
  }
}

export type CatalogState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; catalog: Catalog };

/** Come loadRows, ma senza sessione. Da chiamare nel contesto di injection di un componente. */
export function loadCatalog() {
  const api = inject(PublicApi);
  const destroyRef = inject(DestroyRef);
  const state = signal<CatalogState>({ kind: 'loading' });
  const reload = () => {
    state.set({ kind: 'loading' });
    api.catalog().pipe(takeUntilDestroyed(destroyRef)).subscribe({
      next: (catalog) => state.set({ kind: 'ready', catalog }),
      error: () => state.set({ kind: 'error' }),
    });
  };
  reload();
  return { state: state.asReadonly(), reload };
}
```

`catalog-filter.ts`:

```ts
import { CatalogStand, PositionType } from './public-api';

export const POSITIONS: Record<PositionType, string> = {
  LINEA: 'In linea', ANGOLO: 'Ad angolo', PENISOLA: 'A penisola', ISOLA: 'A isola',
};

export interface StandFilters {
  pavilion: string;
  position: string;
  minSqm: number | null;
  maxSqm: number | null;
}

export const filterStands = (stands: CatalogStand[], f: StandFilters) =>
  stands.filter(
    (s) =>
      (!f.pavilion || s.pavilionCode === f.pavilion) &&
      (!f.position || s.positionType === f.position) &&
      (f.minSqm === null || s.sqm >= f.minSqm) &&
      (f.maxSqm === null || s.sqm <= f.maxSqm),
  );
```

`public-shell.ts`:

```ts
import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-public-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="chrome topbar">
      <strong>ARCADE Milano · Espositori</strong>
      <nav class="pills" aria-label="Sezioni">
        <a routerLink="/espositori" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page">Presentazione</a>
        <a routerLink="/espositori/stand" routerLinkActive="active" ariaCurrentWhenActive="page">Stand</a>
      </nav>
      <a routerLink="/accesso">Sei già espositore? Accedi</a>
    </header>
    <main class="content"><router-outlet /></main>
  `,
})
export class PublicShell {}
```

`landing-page.ts`:

```ts
import { Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { money } from '../format/format';
import { StateBox } from '../shared/ui';
import { loadCatalog } from './public-api';

@Component({
  selector: 'app-landing-page',
  imports: [RouterLink, StateBox],
  template: `
    <h1>Esponi ad ARCADE Milano @if (catalog()?.editionYear; as year) { {{ year }} }</h1>
    <p>Videogiochi, esport, indie e cosplay: scegli il padiglione, guarda gli stand liberi e invia una richiesta.</p>
    <p class="hint">Testi in bozza. Prezzi da confermare, IVA esclusa.</p>
    @if (data.state().kind !== 'ready') {
      <app-state-box [kind]="data.state().kind === 'error' ? 'error' : 'loading'" (retry)="data.reload()" />
    } @else if (!catalog()?.pavilions?.length) {
      <p>Al momento non ci sono stand in vendita.</p>
    } @else {
      <div class="tiles">
        @for (p of catalog()!.pavilions; track p.code) {
          <section class="panel tile">
            <h2>{{ p.code }} · {{ p.name }}</h2>
            <p class="big">{{ p.pricePerSqm === null ? 'su richiesta' : money(p.pricePerSqm) }}</p>
            @if (p.pricePerSqm !== null) { <p class="hint">al metro quadrato</p> }
          </section>
        }
      </div>
      <p><a class="cta" routerLink="/espositori/stand">Guarda gli stand disponibili</a></p>
    }
  `,
})
export class LandingPage {
  readonly data = loadCatalog();
  readonly money = money;
  readonly catalog = computed(() => {
    const state = this.data.state();
    return state.kind === 'ready' ? state.catalog : null;
  });
}
```

`catalog-page.ts`:

```ts
import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { decimal, money } from '../format/format';
import { StateBox } from '../shared/ui';
import { POSITIONS, StandFilters, filterStands } from './catalog-filter';
import { loadCatalog } from './public-api';

@Component({
  selector: 'app-catalog-page',
  imports: [RouterLink, StateBox],
  template: `
    <h1>Stand disponibili</h1>
    <p class="hint">Prezzi indicativi, da confermare, IVA esclusa.</p>
    @if (data.state().kind !== 'ready') {
      <app-state-box [kind]="data.state().kind === 'error' ? 'error' : 'loading'" (retry)="data.reload()" />
    } @else {
      <section class="panel settings">
        <label>Padiglione
          <select name="pavilion" (change)="set('pavilion', $event)">
            <option value="">Tutti</option>
            @for (p of catalog()!.pavilions; track p.code) { <option [value]="p.code">{{ p.code }} · {{ p.name }}</option> }
          </select>
        </label>
        <label>Posizione
          <select name="position" (change)="set('position', $event)">
            <option value="">Tutte</option>
            @for (key of positionKeys; track key) { <option [value]="key">{{ positions[key] }}</option> }
          </select>
        </label>
        <label>Metri quadrati da
          <input name="minSqm" type="number" min="0" (input)="setSqm('minSqm', $event)" />
        </label>
        <label>a
          <input name="maxSqm" type="number" min="0" (input)="setSqm('maxSqm', $event)" />
        </label>
      </section>
      <p role="status">{{ visible().length }} stand</p>
      @if (visible().length) {
        <section class="panel">
          <table class="comparison">
            <thead>
              <tr>
                <th scope="col">Stand</th><th scope="col">Padiglione</th><th scope="col">m²</th>
                <th scope="col">Posizione</th><th scope="col">Prezzo indicativo</th><th scope="col">Richiesta</th>
              </tr>
            </thead>
            <tbody>
              @for (s of visible(); track s.standCode) {
                <tr>
                  <th scope="row">{{ s.standCode }}</th>
                  <td>{{ s.pavilionCode }}</td>
                  <td>{{ decimal(s.sqm) }}</td>
                  <td>{{ positions[s.positionType] }}</td>
                  <td>{{ s.indicativePrice === null ? 'su richiesta' : money(s.indicativePrice) }}</td>
                  <td><a [routerLink]="['/espositori/richiesta', s.standCode]">Richiedi</a></td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      } @else {
        <p>Nessuno stand con questi filtri.</p>
      }
    }
  `,
})
export class CatalogPage {
  readonly data = loadCatalog();
  readonly money = money;
  readonly decimal = decimal;
  readonly positions = POSITIONS;
  readonly positionKeys = Object.keys(POSITIONS) as (keyof typeof POSITIONS)[];
  private readonly filters = signal<StandFilters>({ pavilion: '', position: '', minSqm: null, maxSqm: null });

  readonly catalog = computed(() => {
    const state = this.data.state();
    return state.kind === 'ready' ? state.catalog : null;
  });
  readonly visible = computed(() => filterStands(this.catalog()?.stands ?? [], this.filters()));

  set(key: 'pavilion' | 'position', event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.filters.update((f) => ({ ...f, [key]: value }));
  }

  setSqm(key: 'minSqm' | 'maxSqm', event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.filters.update((f) => ({ ...f, [key]: text === '' ? null : Number(text) }));
  }
}
```

`auth.interceptor.ts`, la prima riga della funzione diventa:

```ts
  // Il sito pubblico e il token di prova partono senza sessione e senza intestazione di accesso.
  const open = request.url === `${API}/dev/token` || request.url.startsWith(`${API}/public/`);
  if (!request.url.startsWith(`${API}/`) || open) return next(request);
```

`app.routes.ts`: importare `PublicShell`, `LandingPage`, `CatalogPage` e inserire **prima** della rotta con `path: ''`:

```ts
  {
    path: 'espositori',
    component: PublicShell,
    children: [
      { path: '', component: LandingPage, title: title('Diventa espositore') },
      { path: 'stand', component: CatalogPage, title: title('Stand disponibili') },
    ],
  },
```

`login-page.ts`, sotto il collegamento "Accesso staff":

```html
        <a routerLink="/espositori">Non sei ancora espositore? Guarda gli stand</a>
```

`styles.css`, prima di `@keyframes appear`:

```css
.cta { display: inline-flex; align-items: center; min-height: 2.75rem; padding: 0 1.25rem; border-radius: 999px; border: 1px solid var(--ink); background: var(--accent); font-weight: 700; text-decoration: none; }
```

- [ ] **Step 4:** `npx ng test --watch=false` e `npx ng build` — Expected: PASS, nessun errore.

- [ ] **Step 5: commit** (se autorizzato) — `Sito pubblico: presentazione e catalogo degli stand`

---

### Task 6: Pagina della richiesta

**Files:**
- Create: `frontend/src/app/public/request-rules.ts`, `public/request-page.ts`, `public/request-page.spec.ts`
- Modify: `frontend/src/app/app.routes.ts`, `src/styles.css`

**Interfaces:**
- Consumes: `loadCatalog()`, `PublicApi.send`, `StandRequest` (Task 5).
- Produces: `validateRequest(request): Record<string, string>`; rotta `/espositori/richiesta/:codice`.

- [ ] **Step 1: test che falliscono** (`request-page.spec.ts`)

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Catalog } from './public-api';
import { RequestPage } from './request-page';

const catalog: Catalog = {
  editionYear: 2026,
  pavilions: [{ code: 'P1', name: 'Console & PC', pricePerSqm: 190 }],
  categories: [{ categoryId: 4, name: 'Publisher' }],
  stands: [{ standCode: 'P1-A01', pavilionCode: 'P1', sqm: 18, positionType: 'LINEA', indicativePrice: 3420 }],
};

async function open(code: string) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ codice: code }) } } },
    ],
  });
  const server = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(RequestPage);
  server.expectOne('/api/v1/public/stands').flush(catalog);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const field = <T extends HTMLElement = HTMLInputElement>(name: string) =>
    element.querySelector<T & HTMLElement>(`[name="${name}"]`)!;
  const fill = () => {
    field('companyName').value = 'Prova Giochi Srl';
    field('vatNumber').value = 'IT00000000999';
    field<HTMLSelectElement>('categoryId').value = '4';
    field('city').value = 'Milano';
    field('contactName').value = 'Persona Inventata';
    field('email').value = 'referente@esempio.test';
    field('privacyAccepted').checked = true;
  };
  const submit = async () => {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  const text = () => element.textContent!.replace(/\s+/g, ' ');
  return { server, fixture, element, field, fill, submit, text };
}

const REQUESTS = '/api/v1/public/stand-requests';

describe('richiesta di uno stand', () => {
  it('stand inesistente: messaggio e ritorno all’elenco, niente modulo', async () => {
    const { element, text } = await open('P9-Z99');
    expect(text()).toContain('non è disponibile');
    expect(element.querySelector('form')).toBeNull();
    expect(element.querySelector('a[href="/espositori/stand"]')).not.toBeNull();
  });

  it('campi mancanti: errori sul posto e nessun invio', async () => {
    const { server, submit, element } = await open('P1-A01');
    await submit();
    expect(element.querySelectorAll('[aria-invalid="true"]').length).toBe(7);
    server.expectNone(REQUESTS);
  });

  it('invio valido: corpo corretto, un solo invio, numero di richiesta', async () => {
    const { server, fixture, fill, submit, text } = await open('P1-A01');
    fill();
    await submit();
    await submit();
    const call = server.expectOne(REQUESTS);
    expect(call.request.body).toEqual({
      standCode: 'P1-A01', companyName: 'Prova Giochi Srl', vatNumber: 'IT00000000999', categoryId: 4,
      city: 'Milano', contactName: 'Persona Inventata', email: 'referente@esempio.test', privacyAccepted: true,
    });
    call.flush({ requestNumber: 'RIC-00000001' }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(text()).toContain('RIC-00000001');
    expect(text()).toContain('non blocca lo stand');
  });

  it('stand venduto nel frattempo: messaggio chiaro e dati conservati', async () => {
    const { server, fixture, fill, submit, field, text } = await open('P1-A01');
    fill();
    await submit();
    server.expectOne(REQUESTS).flush({ code: 'STAND_NOT_SELLABLE' }, { status: 422, statusText: 'Unprocessable' });
    await fixture.whenStable();
    expect(text()).toContain('non è più disponibile');
    expect(field('companyName').value).toBe('Prova Giochi Srl');
  });

  it('errori del server sui campi e rete assente', async () => {
    const { server, fixture, fill, submit, field, text } = await open('P1-A01');
    fill();
    await submit();
    server.expectOne(REQUESTS).flush(
      { code: 'VALIDATION_ERROR', errors: [{ field: 'vatNumber', message: 'da 8 a 14 lettere o cifre' }] },
      { status: 422, statusText: 'Unprocessable' });
    await fixture.whenStable();
    expect(field('vatNumber').getAttribute('aria-invalid')).toBe('true');
    await submit();
    server.expectOne(REQUESTS).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(text()).toContain('Invio non riuscito');
    expect(field('city').value).toBe('Milano');
  });
});
```

- [ ] **Step 2:** `npx ng test --watch=false` — Expected: FAIL (modulo mancante).

- [ ] **Step 3: implementazione**

`request-rules.ts` (stesse regole del backend):

```ts
import { StandRequest } from './public-api';

/** Errori per campo, con gli stessi nomi usati dal backend. Il backend ricontrolla tutto. */
export function validateRequest(r: StandRequest): Record<string, string> {
  const errors: Record<string, string> = {};
  const text = (field: 'companyName' | 'city' | 'contactName' | 'email', max: number) => {
    const value = r[field].trim();
    if (!value) errors[field] = 'Obbligatorio';
    else if (value.length > max) errors[field] = `Al massimo ${max} caratteri`;
  };
  text('companyName', 200);
  if (!/^[0-9A-Z]{8,14}$/.test(r.vatNumber.replace(/\s/g, '').toUpperCase())) {
    errors['vatNumber'] = 'Da 8 a 14 lettere o cifre';
  }
  if (r.categoryId === null) errors['categoryId'] = 'Scegli una categoria';
  text('city', 100);
  text('contactName', 100);
  text('email', 200);
  if (!errors['email'] && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email.trim())) {
    errors['email'] = 'Indirizzo non valido';
  }
  if (!r.privacyAccepted) errors['privacyAccepted'] = 'Presa visione obbligatoria';
  return errors;
}
```

`request-page.ts`:

```ts
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { decimal, money } from '../format/format';
import { StateBox } from '../shared/ui';
import { POSITIONS } from './catalog-filter';
import { PublicApi, StandRequest, loadCatalog } from './public-api';
import { validateRequest } from './request-rules';

const FIELDS = [
  { name: 'companyName', label: 'Ragione sociale', type: 'text', complete: 'organization' },
  { name: 'vatNumber', label: 'Partita IVA', type: 'text', complete: 'off' },
  { name: 'city', label: 'Città', type: 'text', complete: 'address-level2' },
  { name: 'contactName', label: 'Referente', type: 'text', complete: 'name' },
  { name: 'email', label: 'Email', type: 'email', complete: 'email' },
];

@Component({
  selector: 'app-request-page',
  imports: [RouterLink, StateBox],
  template: `
    <h1>Richiesta dello stand {{ code }}</h1>
    @if (requestNumber(); as number) {
      <section class="panel" role="status">
        <h2>Richiesta inviata</h2>
        <p>Il numero della tua richiesta è</p>
        <p class="big">{{ number }}</p>
        <p>La richiesta non blocca lo stand e non è un contratto: il commerciale la deve valutare.</p>
        <a routerLink="/espositori/stand">Torna agli stand</a>
      </section>
    } @else if (data.state().kind !== 'ready') {
      <app-state-box [kind]="data.state().kind === 'error' ? 'error' : 'loading'" (retry)="data.reload()" />
    } @else if (stand(); as s) {
      <section class="panel">
        <p><strong>{{ s.standCode }}</strong> · padiglione {{ s.pavilionCode }} · {{ decimal(s.sqm) }} m² ·
          {{ positions[s.positionType] }}</p>
        <p>Prezzo indicativo: <strong>{{ s.indicativePrice === null ? 'su richiesta' : money(s.indicativePrice) }}</strong>
          (da confermare, IVA esclusa)</p>
      </section>
      <form class="panel form" novalidate (submit)="submit($event)">
        @for (f of fields; track f.name) {
          <label>{{ f.label }}
            <input [name]="f.name" [type]="f.type" [attr.autocomplete]="f.complete"
              [attr.aria-invalid]="!!errors()[f.name]" />
            @if (errors()[f.name]; as message) { <span class="error">{{ message }}</span> }
          </label>
        }
        <label>Categoria
          <select name="categoryId" [attr.aria-invalid]="!!errors()['categoryId']">
            <option value="">Scegli…</option>
            @for (c of categories(); track c.categoryId) { <option [value]="c.categoryId">{{ c.name }}</option> }
          </select>
          @if (errors()['categoryId']; as message) { <span class="error">{{ message }}</span> }
        </label>
        <p class="warning">Informativa privacy: testo segnaposto, non ancora redatto. Usare solo dati inventati.</p>
        <label class="check">
          <input name="privacyAccepted" type="checkbox" [attr.aria-invalid]="!!errors()['privacyAccepted']" />
          Ho letto l’informativa
        </label>
        @if (errors()['privacyAccepted']; as message) { <span class="error">{{ message }}</span> }
        <div role="alert">
          @switch (failure()) {
            @case ('taken') {
              <p class="error">Lo stand non è più disponibile.
                <a routerLink="/espositori/stand">Scegline un altro</a></p>
            }
            @case ('network') { <p class="error">Invio non riuscito. Riprova tra poco.</p> }
          }
        </div>
        <button class="primary" type="submit" [attr.aria-busy]="busy()" [disabled]="busy()">
          {{ busy() ? 'Invio in corso…' : 'Invia richiesta' }}
        </button>
      </form>
    } @else {
      <section class="panel">
        <p>Questo stand non è disponibile.</p>
        <a routerLink="/espositori/stand">Torna agli stand</a>
      </section>
    }
  `,
})
export class RequestPage {
  private readonly api = inject(PublicApi);
  readonly code = inject(ActivatedRoute).snapshot.paramMap.get('codice') ?? '';
  readonly data = loadCatalog();
  readonly fields = FIELDS;
  readonly positions = POSITIONS;
  readonly money = money;
  readonly decimal = decimal;
  readonly busy = signal(false);
  readonly errors = signal<Record<string, string>>({});
  readonly failure = signal<'taken' | 'network' | null>(null);
  readonly requestNumber = signal<string | null>(null);

  private readonly catalog = computed(() => {
    const state = this.data.state();
    return state.kind === 'ready' ? state.catalog : null;
  });
  readonly categories = computed(() => this.catalog()?.categories ?? []);
  readonly stand = computed(() => this.catalog()?.stands.find((s) => s.standCode === this.code));

  submit(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    const form = event.target as HTMLFormElement;
    const field = (name: string) => form.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
    const text = (name: string) => field(name).value.trim();
    const request: StandRequest = {
      standCode: this.code,
      companyName: text('companyName'),
      vatNumber: text('vatNumber'),
      categoryId: text('categoryId') ? Number(text('categoryId')) : null,
      city: text('city'),
      contactName: text('contactName'),
      email: text('email'),
      privacyAccepted: field('privacyAccepted').checked,
    };
    const errors = validateRequest(request);
    this.errors.set(errors);
    this.failure.set(null);
    const first = Object.keys(errors)[0];
    if (first) {
      field(first).focus();
      return;
    }
    this.busy.set(true);
    this.api.send(request).subscribe({
      next: (answer) => {
        this.busy.set(false);
        this.requestNumber.set(answer.requestNumber);
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        const fieldErrors: { field: string; message: string }[] = error.error?.errors ?? [];
        if (error.status === 422 && error.error?.code === 'STAND_NOT_SELLABLE') this.failure.set('taken');
        else if (error.status === 422 && fieldErrors.length) {
          this.errors.set(Object.fromEntries(fieldErrors.map((e) => [e.field, e.message])));
        } else this.failure.set('network');
      },
    });
  }
}
```

`app.routes.ts`: importare `RequestPage` e aggiungere ai figli di `espositori`:

```ts
      { path: 'richiesta/:codice', component: RequestPage, title: title('Richiesta stand') },
```

`styles.css`, dopo `.cta`:

```css
.form { display: grid; gap: 0.75rem; max-width: 34rem; }
.form label { display: grid; gap: 0.35rem; }
.form label.check { display: flex; align-items: center; gap: 0.6rem; }
input[type='checkbox'] { min-height: 0; width: 1.25rem; height: 1.25rem; padding: 0; }
```

- [ ] **Step 4:** `npx ng test --watch=false` e `npx ng build` — Expected: PASS.

- [ ] **Step 5: commit** (se autorizzato) — `Sito pubblico: modulo di richiesta di uno stand`

---

### Task 7: Comando della demo, documenti e prova completa

**Files:**
- Modify: `scripts/demo.ps1`, `docs/09-scaletta-demo-sal2.md`, `docs/api/README.md`, `backend/README.md`, `frontend/README.md`, `docs/06-assegnazione-task-bid.md`

- [ ] **Step 1: comando `richieste`**

In `demo.ps1`: aggiungere `'richieste'` al `ValidateSet`; nel commento iniziale la riga `#   .\scripts\demo.ps1 richieste    elenca le richieste di stand arrivate dal sito pubblico`; aggiornare il testo di "Uso"; aggiungere la funzione prima di `Stop-Demo`:

```powershell
function Show-Requests {
    if (-not (Test-Container $Demo)) { throw 'Il database della demo non esiste: esegui prima  .\scripts\demo.ps1 ripristina' }
    Invoke-Docker start $Demo | Out-Null
    Wait-Database $Demo
    Invoke-Docker exec $Demo psql -U $script:Utente -d $script:Database -v ON_ERROR_STOP=1 -c "select r.request_number as numero, s.stand_code as stand, r.company_name as azienda, r.vat_number as piva, r.contact_name as referente, r.email, to_char(r.created_at at time zone 'Europe/Rome', 'DD/MM HH24:MI') as ricevuta from core.stand_request r join core.stand_edition se using (stand_edition_id) join core.stand s using (stand_id) order by r.request_id"
}
```

e nello `switch` finale: `'richieste'  { Show-Requests }`.

In `Start-Demo`, tra gli indirizzi stampati: `Write-Host '  Sito pubblico: http://localhost:4200/espositori'`.

- [ ] **Step 2: documenti**

- `docs/09-scaletta-demo-sal2.md`: leggere il file e aggiungere nello stesso stile i passi del portale con i dati caricati (ID 136, dopo `contratto`) e del sito pubblico (catalogo → richiesta → `demo.ps1 richieste`), con i limiti dichiarati dalla specifica.
- `docs/api/README.md`: una sezione "Sito pubblico" con i due indirizzi, i campi e il codice `STAND_NOT_SELLABLE`; dire che non sono in `openapi.yaml`.
- `backend/README.md` e `frontend/README.md`: endpoint e pagine nuovi; il portale non usa più dati demo.
- `docs/06-assegnazione-task-bid.md`: stato di `#36`–`#39` solo per ciò che è stato davvero provato; data della presentazione finale 11/12.

- [ ] **Step 3: prova completa**

```powershell
.\scripts\demo.ps1 ferma
```
```powershell
.\scripts\demo.ps1 ripristina
```
```powershell
.\scripts\demo.ps1 avvia
```
```powershell
.\scripts\demo.ps1 contratto
```

Nel browser: portale con ID 136 e un secondo ID; staff invariato; `/espositori` → stand → richiesta con dati inventati → numero; lo stand venduto da `contratto` non compare nel catalogo; larghezza da telefono; console senza errori. Poi:

```powershell
.\scripts\demo.ps1 richieste
```

- [ ] **Step 4: tutti i test**

`.\mvnw.cmd -B test` in `backend/`, `npx ng test --watch=false` e `npx ng build` in `frontend/`, `sh database/tests/docker_init_smoke.sh` dalla radice (Git Bash). Expected: tutto PASS. Riportare i numeri nel resoconto.

- [ ] **Step 5: commit** (se autorizzato) — `Demo finale: richieste di stand nello script e documenti aggiornati`
