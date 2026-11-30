# BID-05 Dashboard staff — Piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** una dashboard per lo staff in fiera che mostra subito il rischio di affollamento, con una giornata simulata e dati demo.

**Architecture:** stessa applicazione Angular del portale, pagine sotto `/staff`. La sessione diventa comune alle due aree. Le regole di affollamento sono funzioni pure; le pagine leggono un'interfaccia `OpsSource`, implementata oggi da una simulazione.

**Tech Stack:** Angular 21.2 (standalone, signal, senza zone), RxJS, Vitest. Nessuna libreria nuova.

**Spec:** `docs/superpowers/specs/2026-11-30-bid05-dashboard-staff-design.md` (e, per sessione e logout, la sezione 5 di `2026-11-28-bid06-portale-espositori-design.md`)

## Global Constraints

- Ramo `task-05`. Commit locali a fine task; **nessun push o PR senza richiesta di Mattia**. **Nessuna attribuzione a Claude** nei commit. `git add` solo con percorsi espliciti.
- **Backend invariato:** nessuna modifica Java e nessuna migrazione.
- Token solo in memoria; durata 60 minuti e inattività 15 minuti **invariate**.
- Presenze sempre chiamate **stime**; padiglioni **mai sommati**; solo numeri complessivi; etichetta **"dati demo"**.
- Avviso da **90% compreso** (`presenza * 10 >= capienza * 9`); percentuale arrotondata per difetto; dato mancante `—` con spiegazione, lo zero resta `0`.
- Stati riconoscibili anche **senza colore** (icona e testo). Testi in italiano.
- "Nessun padiglione al 90% o oltre" compare **solo** nello stato Aggiornato.
- Dati inventati, nessun dato del cliente nel repository.
- Tutti i test esistenti devono continuare a passare. Comandi da `frontend/`: `npx ng test --watch=false` e `npx ng build`.

## Review Focus

1. "Esci" premuto, o inattività rilevata, **dopo** la scadenza del token (anche dopo una sospensione): nessuna chiamata di logout, "Sessione scaduta" (Task 1).
2. Stesso browser con una scheda staff e una espositore, o due operatori diversi: il logout di uno non chiude l'altro (Task 1).
3. Nome operatore con spazi attorno, maiuscole o `espositore-1`: spazi tolti, maiuscole rifiutate, e il `sub` inviato inizia sempre con `staff-` (Task 3).
4. Capienza abbassata mentre i dati sono in pausa o non aggiornati: l'avviso compare subito, ancora **senza** presentare lo stato come attuale (Task 5).
5. "Ricomincia" dopo un allarme: avvisi, picchi e andamento della giornata precedente spariscono (Task 2).

## Struttura dei file

| File (sotto `frontend/src/app/`) | Compito |
|---|---|
| `auth/session.store.ts`, `auth.service.ts`, `tab-sync.ts`, `inactivity.ts` | sessione comune, accesso staff, avviso di inattività |
| `auth/expiry.ts` | fine della sessione all'ora di scadenza |
| `auth/areas.ts`, `guards.ts`, `messages.ts` | percorsi per area, protezione, messaggi |
| `staff/rules.ts` | regole pure di affollamento |
| `staff/ops-source.ts`, `demo-day.ts`, `simulation.ts` | interfaccia dei dati, giornata inventata, simulazione |
| `staff/settings.ts`, `views.ts` | capienze e permanenza; vista per padiglione |
| `staff/staff-login-page.ts`, `staff-shell.ts`, `session-warnings.ts`, `data-status.ts` | accesso, cornice, avvisi di sessione, stato dei dati |
| `staff/crowd-page.ts`, `entries-page.ts`, `stands-page.ts` | le tre pagine |

---

### Task 1: Sessione comune, scadenza e aree

**Files:**
- Create: `auth/areas.ts`, `auth/expiry.ts`, `auth/messages.ts`, `auth/areas.spec.ts`
- Modify: `auth/session.store.ts`, `auth/auth.service.ts`, `auth/tab-sync.ts`, `auth/inactivity.ts`, `auth/guards.ts`, `auth/login-page.ts`, `app.ts`, `app.routes.ts`
- Modify (solo adeguamento): `auth/auth.spec.ts`, `auth/protection.spec.ts`, `auth/inactivity-tabs.spec.ts`, `app-session.spec.ts`, `data/data.spec.ts`, `pages/pages.spec.ts`

**Interfaces:**
- Produces:
  - `type Area = 'exhibitor' | 'staff'`; `interface SessionUser { area: Area; name: string }`; `exhibitorUser(id: number)`, `staffUser(name: string): SessionUser` (`name` = `staff-<nome>`).
  - `SessionStore.start(token: string, user: SessionUser, expiresInSeconds?: number)`, `.user: SessionUser | null`, `.lastArea: Area`, `.expiresAt: Signal<number | null>`, `.isExpired(): boolean`; `Notice` comprende `'expired' | 'forbidden'`.
  - `AuthService.loginStaff(operator: string): Promise<boolean>`.
  - `loginPath(area)`, `homePath(area)`; `areaGuard(area)`, `guestGuard(area)`; `ExpiryWatcher.start()/stop()`.
  - Messaggi tra schede `{ type: 'logout' | 'activity', user: string }`.

- [ ] **Step 1: Adeguare i test esistenti alla nuova firma**

Sono modifiche meccaniche; le verifiche non cambiano.
- In ogni spec, `session.start('X', 7)` diventa `session.start('X', exhibitorUser(7))` (importare `exhibitorUser` da `session.store`).
- In `auth.spec.ts` e `inactivity-tabs.spec.ts`, nei messaggi tra schede `exhibitorId: 7` diventa `user: 'espositore-7'` e `exhibitorId: 8` diventa `user: 'espositore-8'`; in `inactivity-tabs.spec.ts`:

```ts
  const otherTab = (id: number) => channel.onmessage!({ data: { type: 'activity', user: `espositore-${id}` } });
```

- [ ] **Step 2: Scrivere i test nuovi**

`auth/areas.spec.ts`:

```ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { homePath, loginPath } from './areas';
import { ExpiryWatcher } from './expiry';
import { SessionStore, exhibitorUser, staffUser } from './session.store';
import { CHANNEL_FACTORY, ChannelLike } from './tab-sync';

const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('sessione comune', () => {
  let auth: AuthService;
  let session: SessionStore;
  let server: HttpTestingController;
  let channel: ChannelLike;

  beforeEach(() => {
    channel = { onmessage: null, postMessage: () => {}, close: () => {} };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: CHANNEL_FACTORY, useValue: () => channel },
      ],
    });
    auth = TestBed.inject(AuthService);
    session = TestBed.inject(SessionStore);
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => server.verify());

  async function enterStaff(roles: string[]) {
    const done = auth.loginStaff('mario');
    const token = server.expectOne('/api/v1/dev/token');
    expect(token.request.body).toEqual({ username: 'staff-mario', roles: ['OPS'] });
    token.flush({ accessToken: 'tk', expiresInSeconds: 3600 });
    await tick();
    server.expectOne('/api/v1/me').flush({ username: 'staff-mario', roles });
    return done;
  }

  it('accesso staff con ruolo OPS', async () => {
    expect(await enterStaff(['OPS'])).toBe(true);
    expect(session.user).toEqual({ area: 'staff', name: 'staff-mario' });
  });

  it('senza ruolo OPS esegue il logout e lo spiega', async () => {
    const done = enterStaff(['EXHIBITOR']);
    await tick();
    await tick();
    server.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    expect(await done).toBe(false);
    expect(session.notice()).toBe('forbidden');
  });

  it('il logout di un altro utente, anche di un’altra area, non chiude la sessione', () => {
    session.start('t', staffUser('mario'));
    for (const user of ['staff-anna', 'espositore-1']) {
      channel.onmessage!({ data: { type: 'logout', user } });
      expect(session.status()).toBe('authenticated');
    }
    channel.onmessage!({ data: { type: 'logout', user: 'staff-mario' } });
    expect(session.status()).toBe('anonymous');
    expect(session.lastArea).toBe('staff');
  });

  it('i percorsi seguono l’area', () => {
    expect([loginPath('staff'), homePath('staff')]).toEqual(['/staff/accesso', '/staff/affollamento']);
    expect([loginPath('exhibitor'), homePath('exhibitor')]).toEqual(['/accesso', '/riepilogo']);
  });

  describe('scadenza', () => {
    let watcher: ExpiryWatcher;

    beforeEach(() => {
      vi.useFakeTimers();
      watcher = TestBed.inject(ExpiryWatcher);
      session.start('t', exhibitorUser(7), 600);
      session.profile.set({ exhibitorId: 7, exhibitorCode: 'E', legalName: 'N', categoryName: 'C' });
      watcher.start();
    });

    afterEach(() => {
      watcher.stop();
      vi.useRealTimers();
    });

    it('all’ora di scadenza cancella token e dati senza chiamare il logout', () => {
      vi.advanceTimersByTime(599_000);
      expect(session.status()).toBe('authenticated');
      vi.advanceTimersByTime(2_000);
      expect(session.status()).toBe('anonymous');
      expect(session.notice()).toBe('expired');
      expect(session.token).toBeNull();
      expect(session.profile()).toBeNull();
      server.expectNone('/api/v1/auth/logout');
    });

    it('logout richiesto dopo la scadenza (computer sospeso): nessuna chiamata', async () => {
      vi.setSystemTime(Date.now() + 601_000);
      await auth.logout();
      expect(session.notice()).toBe('expired');
      server.expectNone('/api/v1/auth/logout');
    });

    it('logout non confermato: alla scadenza si chiude', async () => {
      const done = auth.logout();
      server.expectOne('/api/v1/auth/logout').error(new ProgressEvent('error'));
      await done;
      expect(session.status()).toBe('logout-pending');
      vi.advanceTimersByTime(601_000);
      expect(session.status()).toBe('anonymous');
    });
  });
});
```

- [ ] **Step 3: Verificare il fallimento**

Run: `npx ng test --watch=false`. Expected: errore di compilazione (`exhibitorUser`, `areas`, `expiry` mancanti).

- [ ] **Step 4: Implementare**

`auth/session.store.ts` (sostituire tutto):

```ts
import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

export type SessionStatus = 'anonymous' | 'authenticated' | 'logout-pending';
export type Notice = 'logged-out' | 'ended' | 'expired' | 'not-found' | 'forbidden' | 'login-failed' | null;
export type Area = 'exhibitor' | 'staff';

/** `name` è il `sub` del token: identifica l'utente anche tra le schede. */
export interface SessionUser {
  area: Area;
  name: string;
}

export const exhibitorUser = (id: number): SessionUser => ({ area: 'exhibitor', name: `espositore-${id}` });
export const staffUser = (operator: string): SessionUser => ({ area: 'staff', name: `staff-${operator}` });

export interface PortalProfile {
  exhibitorId: number;
  exhibitorCode: string;
  legalName: string;
  categoryName: string;
}

/** Stato della sessione, solo in memoria: ricaricando la pagina si rifà l'accesso. */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  #token: string | null = null;
  #user: SessionUser | null = null;
  readonly #status = signal<SessionStatus>('anonymous');
  readonly #expiresAt = signal<number | null>(null);
  readonly #ended = new Subject<void>();

  readonly status = this.#status.asReadonly();
  readonly expiresAt = this.#expiresAt.asReadonly();
  readonly profile = signal<PortalProfile | null>(null);
  readonly notice = signal<Notice>(null);
  readonly ended$ = this.#ended.asObservable();
  /** Area dell'ultima sessione: serve per tornare all'accesso giusto. */
  lastArea: Area = 'exhibitor';

  get token(): string | null {
    return this.#token;
  }

  get user(): SessionUser | null {
    return this.#user;
  }

  start(token: string, user: SessionUser, expiresInSeconds = 3600): void {
    this.#token = token;
    this.#user = user;
    this.lastArea = user.area;
    this.#expiresAt.set(Date.now() + expiresInSeconds * 1000);
    this.notice.set(null);
    this.#status.set('authenticated');
  }

  /** Usa l'ora, non i timer: vale anche dopo la sospensione del computer. */
  isExpired(): boolean {
    const expiresAt = this.#expiresAt();
    return expiresAt !== null && Date.now() >= expiresAt;
  }

  /** Logout in corso: i dati spariscono, il token resta solo per chiamare il logout. */
  lock(): void {
    this.#status.set('logout-pending');
    this.profile.set(null);
    this.#ended.next();
  }

  clear(notice: Notice): void {
    if (this.#status() === 'anonymous') return;
    this.#token = null;
    this.#user = null;
    this.#expiresAt.set(null);
    this.profile.set(null);
    this.notice.set(notice);
    this.#status.set('anonymous');
    this.#ended.next();
  }
}
```

`auth/tab-sync.ts`: nel costruttore e nei due metodi usare il nome utente.

```ts
    this.channel.onmessage = ({ data }) => {
      const message = data as { type?: string; user?: string };
      if (!this.session.user || message?.user !== this.session.user.name) return;
      if (message.type === 'logout') this.session.clear('ended');
      else if (message.type === 'activity') this.activity.next();
    };
```

```ts
  announceLogout(user: string): void {
    this.channel.postMessage({ type: 'logout', user });
  }

  announceActivity(user: string): void {
    this.channel.postMessage({ type: 'activity', user });
  }
```

`auth/inactivity.ts`, in `onActivity`, sostituire le righe che leggono `exhibitorId` con:

```ts
    const user = this.session.user;
    if (user && Date.now() - this.lastAnnounce >= ANNOUNCE_EVERY_MS) {
      this.lastAnnounce = Date.now();
      this.tabs.announceActivity(user.name);
    }
```

`auth/auth.service.ts`: sostituire il metodo `login` con i tre metodi seguenti (importare `SessionUser`, `exhibitorUser`, `staffUser` da `./session.store`):

```ts
  /** Accesso di prova degli espositori: esiste solo se il backend gira con il profilo dev. */
  async login(exhibitorId: number): Promise<boolean> {
    const opened = await this.openSession(
      { username: 'portale', roles: ['EXHIBITOR'], exhibitorId }, exhibitorUser(exhibitorId));
    if (!opened) return false;
    try {
      this.session.profile.set(await firstValueFrom(this.http.get<PortalProfile>(`${API}/portal/me`)));
      return true;
    } catch (error) {
      const notFound = error instanceof HttpErrorResponse && error.status === 404;
      await this.logout(notFound ? 'not-found' : 'login-failed');
      return false;
    }
  }

  /** Accesso di prova dello staff. Il prefisso `staff-` evita nomi uguali a quelli degli espositori. */
  async loginStaff(operator: string): Promise<boolean> {
    const user = staffUser(operator);
    if (!(await this.openSession({ username: user.name, roles: ['OPS'] }, user))) return false;
    try {
      const me = await firstValueFrom(this.http.get<{ roles: string[] }>(`${API}/me`));
      if (me.roles.includes('OPS')) return true;
      await this.logout('forbidden');
    } catch {
      await this.logout('login-failed');
    }
    return false;
  }

  private async openSession(body: object, user: SessionUser): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.http.post<{ accessToken: string; expiresInSeconds?: number }>(`${API}/dev/token`, body));
      this.session.start(response.accessToken, user, response.expiresInSeconds);
      return true;
    } catch {
      this.session.lastArea = user.area;
      this.session.notice.set('login-failed');
      return false;
    }
  }
```

In `logout`, dopo la riga del controllo di stato:

```ts
    // Token già scaduto: la sessione è finita sul server e le altre non vanno toccate.
    if (this.session.isExpired()) {
      this.session.clear('expired');
      return;
    }
```

In `send`, sostituire le righe dell'avviso alle altre schede:

```ts
      const user = this.session.user!.name;
      this.session.clear(this.successNotice);
      this.tabs.announceLogout(user);
```

`auth/expiry.ts`:

```ts
import { Injectable, inject } from '@angular/core';
import { SessionStore } from './session.store';

const CHECK_EVERY_MS = 1_000;

/** Alla scadenza del token cancella token e dati, senza aspettare una richiesta. */
@Injectable({ providedIn: 'root' })
export class ExpiryWatcher {
  private readonly session = inject(SessionStore);
  private timer: ReturnType<typeof setInterval> | undefined;

  start(): void {
    this.stop();
    this.timer = setInterval(() => {
      if (this.session.isExpired()) this.session.clear('expired');
    }, CHECK_EVERY_MS);
  }

  stop(): void {
    clearInterval(this.timer);
  }
}
```

`auth/areas.ts`:

```ts
import { Area } from './session.store';

export const loginPath = (area: Area) => (area === 'staff' ? '/staff/accesso' : '/accesso');
export const homePath = (area: Area) => (area === 'staff' ? '/staff/affollamento' : '/riepilogo');
```

`auth/guards.ts` (sostituire tutto):

```ts
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { homePath, loginPath } from './areas';
import { Area, SessionStore } from './session.store';

/** Protegge le schermate; i dati li deve proteggere il backend. */
export const areaGuard = (area: Area): CanActivateFn => () => {
  const session = inject(SessionStore);
  const current = session.status() === 'authenticated' ? session.user!.area : null;
  if (current === area) return true;
  return inject(Router).parseUrl(current ? homePath(current) : loginPath(area));
};

export const guestGuard = (area: Area): CanActivateFn => () => {
  const session = inject(SessionStore);
  if (session.status() !== 'authenticated') return true;
  return inject(Router).parseUrl(homePath(session.user!.area));
};
```

(`area` del `guestGuard` documenta di quale accesso si tratta; il reindirizzamento va alla pagina della sessione aperta.)

`auth/messages.ts`:

```ts
import { Notice } from './session.store';

export const NOTICE_MESSAGES: Record<NonNullable<Notice>, string> = {
  'logged-out': 'Sei uscito. Le tue sessioni sono state chiuse.',
  ended: 'Sessione terminata. Accedi di nuovo.',
  expired: 'Sessione scaduta. Accedi di nuovo.',
  'not-found': 'Espositore non trovato.',
  forbidden: 'Accesso non consentito.',
  'login-failed': 'Accesso non riuscito. Controlla che il backend sia avviato con il profilo dev.',
};
```

`auth/login-page.ts`: eliminare la costante `MESSAGES` e il tipo `Notice` dagli import, importare `NOTICE_MESSAGES` da `./messages` e usare `readonly messages = NOTICE_MESSAGES;`.

`app.routes.ts`: `canActivate: [guestGuard('exhibitor')]` per `accesso`; `canActivate` e `canActivateChild: [areaGuard('exhibitor')]` per la cornice del portale.

`app.ts`, sostituire il costruttore (importare `ExpiryWatcher` e `loginPath`):

```ts
  constructor() {
    const router = inject(Router);
    const watcher = inject(InactivityWatcher);
    const expiry = inject(ExpiryWatcher);
    let wasAuthenticated = false;
    effect(() => {
      const status = this.session.status();
      if (status === 'anonymous') expiry.stop();
      else expiry.start();
      if (status === 'authenticated') {
        watcher.start();
        wasAuthenticated = true;
      } else {
        watcher.stop();
        if (status === 'anonymous' && wasAuthenticated) {
          wasAuthenticated = false;
          void router.navigateByUrl(loginPath(this.session.lastArea));
        }
      }
    });
  }
```

- [ ] **Step 5: Test e build.** Run: `npx ng test --watch=false` e `npx ng build`. Expected: tutti i test passano, build senza errori.

- [ ] **Step 6: Commit** — `git add frontend/src/app` — "BID-05: sessione comune a espositori e staff, con scadenza"

---

### Task 2: Regole di affollamento e simulazione

**Files:**
- Create: `staff/rules.ts`, `staff/ops-source.ts`, `staff/demo-day.ts`, `staff/simulation.ts`, `staff/settings.ts`, `staff/views.ts`
- Test: `staff/rules.spec.ts`, `staff/simulation.spec.ts`

**Interfaces:**
- Consumes: `SessionStore.ended$`.
- Produces:
  - `presenceSeries(entries: number[], dwellMinutes: number): number[]`, `fillPercent(p, c)`, `isOverThreshold(p, c)`, `trendOf(series, capacity): 'up'|'down'|'stable'|null`, `peakOf(series): {value, step} | null`, `stepTime(step): string`, `parseCapacity(text): number | null`, `DWELL_OPTIONS`, `dataStatus({step, finished, paused, missed}): DataStatus`.
  - `OpsSource { readonly demo: boolean; readonly snapshot: Signal<OpsSnapshot>; readonly feed: Signal<Feed> }`, token `OPS_SOURCE`.
  - `Simulation` (`start()`, `togglePause()`, `toggleInterrupt()`, `restart()`, `reset()`, segnali `running`, `interrupted`), costante `TICK_MS = 3000`.
  - `StaffSettings` (`capacities`, `dwell`, `setCapacity(code, text): boolean`, `setDwell(minutes): void`, `reset()`).
  - `pavilionViews(snapshot, capacities, dwell): PavilionView[]`, `alertsOf(views): PavilionView[]`.

- [ ] **Step 1: Scrivere i test**

`staff/rules.spec.ts`:

```ts
import {
  DWELL_OPTIONS, dataStatus, fillPercent, isOverThreshold, parseCapacity, peakOf, presenceSeries, stepTime, trendOf,
} from './rules';

describe('regole di affollamento', () => {
  it('la soglia comprende il 90% e la percentuale è per difetto', () => {
    expect([isOverThreshold(89, 100), isOverThreshold(90, 100)]).toEqual([false, true]);
    expect([fillPercent(899, 1000), isOverThreshold(899, 1000)]).toEqual([89, false]);
    expect([fillPercent(950, 900), isOverThreshold(950, 900)]).toEqual([105, true]);
  });

  it('presenza = entrati negli ultimi N minuti, a passi di 15', () => {
    const entries = [10, 20, 30, 40];
    expect(presenceSeries(entries, 15)).toEqual([10, 20, 30, 40]);
    expect(presenceSeries(entries, 30)).toEqual([10, 30, 50, 70]);
    expect(presenceSeries(entries, 360)).toEqual([10, 30, 60, 100]);
    expect(presenceSeries([], 90)).toEqual([]);
  });

  it('andamento rispetto a 30 minuti prima, con soglia di 5 punti di capienza', () => {
    expect(trendOf([100, 120], 1000)).toBeNull();
    expect(trendOf([100, 0, 150], 1000)).toBe('up');
    expect(trendOf([150, 0, 100], 1000)).toBe('down');
    expect(trendOf([100, 999, 149], 1000)).toBe('stable');
  });

  it('picco: a parità di valore il primo', () => {
    expect(peakOf([1, 5, 3, 5])).toEqual({ value: 5, step: 2 });
    expect(peakOf([])).toBeNull();
  });

  it('orari a passi di 15 minuti dalle 09:00', () => {
    expect([stepTime(1), stepTime(14), stepTime(34)]).toEqual(['09:15', '12:30', '17:30']);
  });

  it('capienza: solo interi da 1 a 100000', () => {
    expect(parseCapacity(' 900 ')).toBe(900);
    expect(parseCapacity('100000')).toBe(100000);
    for (const bad of ['', '0', '-5', '12.5', '12a', '1e3', '100001']) expect(parseCapacity(bad)).toBeNull();
  });

  it('permanenza da 15 a 360 a passi di 15', () => {
    expect([DWELL_OPTIONS[0], DWELL_OPTIONS.at(-1), DWELL_OPTIONS.length]).toEqual([15, 360, 24]);
    expect(DWELL_OPTIONS).toContain(90);
  });

  it('stato dei dati, con precedenza concluso, non aggiornato, pausa', () => {
    const base = { step: 5, finished: false, paused: false, missed: 0 };
    expect(dataStatus(base)).toBe('current');
    expect(dataStatus({ ...base, step: 0 })).toBe('waiting');
    expect(dataStatus({ ...base, paused: true })).toBe('paused');
    expect(dataStatus({ ...base, missed: 2 })).toBe('current');
    expect(dataStatus({ ...base, missed: 3 })).toBe('stale');
    expect(dataStatus({ ...base, missed: 3, paused: true })).toBe('stale');
    expect(dataStatus({ ...base, missed: 3, finished: true })).toBe('finished');
  });
});
```

`staff/simulation.spec.ts`:

```ts
import { TestBed } from '@angular/core/testing';
import { SessionStore, staffUser } from '../auth/session.store';
import { dataStatus, isOverThreshold, presenceSeries } from './rules';
import { StaffSettings } from './settings';
import { Simulation, TICK_MS } from './simulation';
import { alertsOf, pavilionViews } from './views';

describe('simulazione', () => {
  let simulation: Simulation;
  let settings: StaffSettings;
  let session: SessionStore;

  beforeEach(() => {
    vi.useFakeTimers();
    session = TestBed.inject(SessionStore);
    simulation = TestBed.inject(Simulation);
    settings = TestBed.inject(StaffSettings);
    session.start('t', staffUser('mario'));
    simulation.start();
  });

  afterEach(() => {
    simulation.reset();
    vi.useRealTimers();
  });

  const run = (ticks: number) => vi.advanceTimersByTime(ticks * TICK_MS);
  const views = () => pavilionViews(simulation.snapshot(), settings.capacities(), settings.dwell());
  const status = () => dataStatus({ step: simulation.snapshot().step, ...simulation.feed() });

  it('avanza di un passo ogni tre secondi e finisce alle 17:30', () => {
    expect(status()).toBe('waiting');
    run(1);
    expect(simulation.snapshot().step).toBe(1);
    run(100);
    expect(simulation.snapshot().step).toBe(34);
    expect(status()).toBe('finished');
  });

  it('con i valori iniziali solo P2 supera il 90% e poi rientra', () => {
    run(34);
    const capacities = settings.capacities();
    const over = simulation.snapshot().pavilions.map((p) =>
      presenceSeries(p.entries, 90).flatMap((value, i) => (isOverThreshold(value, capacities[p.code]) ? [i + 1] : [])));
    expect(over[0]).toEqual([]);
    expect(over[1]).toEqual([11, 12, 13, 14, 15, 16, 17]);
    expect(over[2]).toEqual([]);
  });

  it('è ripetibile e "Ricomincia" cancella avvisi e picchi precedenti', () => {
    run(14);
    const first = JSON.stringify(simulation.snapshot());
    expect(alertsOf(views()).map((v) => v.code)).toEqual(['P2']);
    simulation.restart();
    expect(simulation.snapshot().step).toBe(0);
    expect(alertsOf(views())).toEqual([]);
    expect(views()[1].peak).toBeNull();
    expect(views()[1].trend).toBeNull();
    run(14);
    expect(JSON.stringify(simulation.snapshot())).toBe(first);
  });

  it('pausa e interruzione hanno stati diversi', () => {
    run(3);
    simulation.togglePause();
    run(10);
    expect([simulation.snapshot().step, status()]).toEqual([3, 'paused']);
    simulation.togglePause();
    simulation.toggleInterrupt();
    run(2);
    expect(status()).toBe('current');
    run(1);
    expect([simulation.snapshot().step, status()]).toEqual([3, 'stale']);
    simulation.togglePause();
    expect(status()).toBe('stale');
    simulation.togglePause();
    simulation.toggleInterrupt();
    run(1);
    expect([simulation.snapshot().step, status()]).toEqual([4, 'current']);
  });

  it('alla fine della sessione si azzerano simulazione, capienze e permanenza', () => {
    run(5);
    expect(settings.setCapacity('P1', '50')).toBe(true);
    settings.setDwell(30);
    session.clear('logged-out');
    run(5);
    expect(simulation.snapshot().step).toBe(0);
    expect(simulation.running()).toBe(false);
    expect(settings.capacities().P1).toBe(1200);
    expect(settings.dwell()).toBe(90);
  });

  it('una capienza o una permanenza non valide lasciano il valore precedente', () => {
    expect(settings.setCapacity('P1', 'abc')).toBe(false);
    settings.setDwell(20);
    expect([settings.capacities().P1, settings.dwell()]).toEqual([1200, 90]);
  });

  it('gli avvisi sono ordinati dal più pieno', () => {
    run(14);
    settings.setCapacity('P1', '100');
    expect(alertsOf(views()).map((v) => v.code)).toEqual(['P1', 'P2']);
  });
});
```

- [ ] **Step 2: Verificare il fallimento.** Run: `npx ng test --watch=false`. Expected: moduli mancanti.

- [ ] **Step 3: Scrivere il codice**

`staff/rules.ts`:

```ts
export const STEP_MINUTES = 15;
export const DAY_STEPS = 34; // 09:00–17:30
export const DWELL_OPTIONS = Array.from({ length: 24 }, (_, i) => (i + 1) * STEP_MINUTES);
export const MAX_CAPACITY = 100_000;
const MISSED_BEFORE_STALE = 3;

export type Trend = 'up' | 'down' | 'stable' | null;
export type DataStatus = 'waiting' | 'current' | 'paused' | 'stale' | 'finished';

/** Presenza STIMATA a ogni passo: persone entrate negli ultimi `dwellMinutes`. */
export function presenceSeries(entries: number[], dwellMinutes: number): number[] {
  const window = dwellMinutes / STEP_MINUTES;
  return entries.map((_, i) => entries.slice(Math.max(0, i - window + 1), i + 1).reduce((a, b) => a + b, 0));
}

export const fillPercent = (presence: number, capacity: number) => Math.floor((presence * 100) / capacity);

/** Dal 90% compreso, con soli numeri interi. */
export const isOverThreshold = (presence: number, capacity: number) => presence * 10 >= capacity * 9;

/** Confronto con 30 minuti prima: cambia se la differenza è almeno 5 punti di capienza. */
export function trendOf(series: number[], capacity: number): Trend {
  if (series.length < 3) return null;
  const delta = series[series.length - 1] - series[series.length - 3];
  if (Math.abs(delta) * 100 < capacity * 5) return 'stable';
  return delta > 0 ? 'up' : 'down';
}

/** `step` è il numero del passo, da 1. A parità di valore vince il primo. */
export function peakOf(series: number[]): { value: number; step: number } | null {
  if (!series.length) return null;
  const value = Math.max(...series);
  return { value, step: series.indexOf(value) + 1 };
}

export function stepTime(step: number): string {
  const minutes = 9 * 60 + step * STEP_MINUTES;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function parseCapacity(text: string): number | null {
  const value = text.trim();
  if (!/^[1-9]\d{0,5}$/.test(value)) return null;
  return Number(value) <= MAX_CAPACITY ? Number(value) : null;
}

export function dataStatus(feed: { step: number; finished: boolean; paused: boolean; missed: number }): DataStatus {
  if (feed.finished) return 'finished';
  if (feed.missed >= MISSED_BEFORE_STALE) return 'stale';
  if (feed.paused) return 'paused';
  return feed.step === 0 ? 'waiting' : 'current';
}
```

`staff/ops-source.ts`:

```ts
import { InjectionToken, Signal, inject } from '@angular/core';
import { Simulation } from './simulation';

export type PavilionCode = 'P1' | 'P2' | 'P3';

export interface PavilionFeed {
  code: PavilionCode;
  name: string;
  /** Persone entrate nel padiglione in ogni passo di 15 minuti già trascorso. */
  entries: number[];
}

export interface OpsSnapshot {
  /** Passi ricevuti: 0 = nessun dato. */
  step: number;
  pavilions: PavilionFeed[];
  /** Ingressi in fiera, ogni persona una volta al giorno. Non è la somma dei padiglioni. */
  hallEntries: number[];
  stands: { code: string; visits: number[] }[];
}

export interface Feed {
  paused: boolean;
  finished: boolean;
  /** Aggiornamenti mancati di seguito. */
  missed: number;
}

/** Un domani una sorgente che legge /ops/* sostituisce la simulazione. */
export interface OpsSource {
  readonly demo: boolean;
  readonly snapshot: Signal<OpsSnapshot>;
  readonly feed: Signal<Feed>;
}

export const OPS_SOURCE = new InjectionToken<OpsSource>('dati operativi', {
  providedIn: 'root',
  factory: () => inject(Simulation),
});
```

`staff/demo-day.ts`:

```ts
import { DAY_STEPS } from './rules';
import { PavilionCode } from './ops-source';

// GIORNATA INVENTATA, per la demo: non descrive nessuna edizione reale.
export const DEMO_PAVILIONS: { code: PavilionCode; name: string; entries: number[] }[] = [
  { code: 'P1', name: 'Padiglione 1', entries: [
    60, 90, 110, 120, 130, 140, 150, 150, 160, 160, 150, 140, 130, 120, 120, 130, 140,
    150, 160, 160, 150, 140, 130, 120, 110, 100, 90, 80, 70, 60, 50, 40, 30, 20] },
  { code: 'P2', name: 'Padiglione 2', entries: [
    40, 60, 80, 90, 100, 110, 120, 130, 140, 150, 165, 175, 170, 150, 130, 110, 95,
    85, 80, 85, 90, 95, 95, 90, 85, 80, 70, 60, 55, 50, 40, 30, 20, 10] },
  { code: 'P3', name: 'Padiglione 3', entries: [
    20, 30, 40, 50, 55, 60, 65, 70, 70, 65, 60, 55, 50, 50, 55, 60, 65,
    70, 70, 65, 60, 55, 50, 45, 40, 40, 35, 30, 30, 25, 20, 15, 10, 5] },
];

export const DEMO_HALL_ENTRIES = [
  90, 130, 170, 190, 200, 210, 220, 230, 240, 235, 225, 210, 190, 170, 160, 155, 150,
  150, 155, 160, 150, 140, 130, 115, 100, 90, 80, 65, 55, 45, 35, 25, 15, 10];

export const DEMO_STANDS = [32, 26, 21, 17, 12, 8].map((base, stand) => ({
  code: `DEMO-0${stand + 1}`,
  visits: Array.from({ length: DAY_STEPS }, (_, step) => base + ((step * 7 + stand * 3) % 9)),
}));
```

`staff/simulation.ts`:

```ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionStore } from '../auth/session.store';
import { DEMO_HALL_ENTRIES, DEMO_PAVILIONS, DEMO_STANDS } from './demo-day';
import { Feed, OpsSnapshot, OpsSource } from './ops-source';
import { DAY_STEPS } from './rules';

export const TICK_MS = 3_000;

/** Giornata inventata che avanza di 15 minuti ogni 3 secondi. Si azzera alla fine della sessione. */
@Injectable({ providedIn: 'root' })
export class Simulation implements OpsSource {
  readonly demo = true;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly step = signal(0);
  private readonly paused = signal(false);
  private readonly missed = signal(0);
  readonly interrupted = signal(false);
  readonly running = signal(false);

  readonly snapshot = computed<OpsSnapshot>(() => {
    const step = this.step();
    return {
      step,
      pavilions: DEMO_PAVILIONS.map((p) => ({ ...p, entries: p.entries.slice(0, step) })),
      hallEntries: DEMO_HALL_ENTRIES.slice(0, step),
      stands: DEMO_STANDS.map((s) => ({ code: s.code, visits: s.visits.slice(0, step) })),
    };
  });

  readonly feed = computed<Feed>(() => ({
    paused: this.paused(),
    finished: this.step() >= DAY_STEPS,
    missed: this.missed(),
  }));

  constructor() {
    inject(SessionStore).ended$.subscribe(() => this.reset());
  }

  start(): void {
    if (this.running()) return;
    this.running.set(true);
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  togglePause(): void {
    this.paused.update((value) => !value);
  }

  /** Simula la sorgente che non risponde. */
  toggleInterrupt(): void {
    this.interrupted.update((value) => !value);
  }

  restart(): void {
    this.reset();
    this.start();
  }

  reset(): void {
    clearInterval(this.timer);
    this.running.set(false);
    this.step.set(0);
    this.paused.set(false);
    this.interrupted.set(false);
    this.missed.set(0);
  }

  private tick(): void {
    if (this.paused() || this.step() >= DAY_STEPS) return;
    if (this.interrupted()) {
      this.missed.update((n) => n + 1);
    } else {
      this.step.update((n) => n + 1);
      this.missed.set(0);
    }
  }
}
```

`staff/settings.ts`:

```ts
import { Injectable, inject, signal } from '@angular/core';
import { SessionStore } from '../auth/session.store';
import { PavilionCode } from './ops-source';
import { DWELL_OPTIONS, parseCapacity } from './rules';

// Capienze di prova INVENTATE: quelle vere non sono ancora note.
const DEFAULT_CAPACITIES: Record<PavilionCode, number> = { P1: 1200, P2: 900, P3: 600 };
const DEFAULT_DWELL = 90;

/** Impostazioni di prova, solo in memoria. */
@Injectable({ providedIn: 'root' })
export class StaffSettings {
  readonly capacities = signal({ ...DEFAULT_CAPACITIES });
  readonly dwell = signal(DEFAULT_DWELL);

  constructor() {
    inject(SessionStore).ended$.subscribe(() => this.reset());
  }

  setCapacity(code: PavilionCode, text: string): boolean {
    const value = parseCapacity(text);
    if (value === null) return false;
    this.capacities.update((all) => ({ ...all, [code]: value }));
    return true;
  }

  setDwell(minutes: number): void {
    if (DWELL_OPTIONS.includes(minutes)) this.dwell.set(minutes);
  }

  reset(): void {
    this.capacities.set({ ...DEFAULT_CAPACITIES });
    this.dwell.set(DEFAULT_DWELL);
  }
}
```

`staff/views.ts`:

```ts
import { OpsSnapshot, PavilionCode } from './ops-source';
import { Trend, fillPercent, isOverThreshold, peakOf, presenceSeries, trendOf } from './rules';

export interface PavilionView {
  code: PavilionCode;
  name: string;
  capacity: number;
  /** Null finché non ci sono dati. */
  presence: number | null;
  percent: number | null;
  over: boolean;
  trend: Trend;
  series: number[];
  peak: { value: number; step: number } | null;
  entriesTotal: number | null;
}

export function pavilionViews(
  snapshot: OpsSnapshot, capacities: Record<PavilionCode, number>, dwell: number,
): PavilionView[] {
  return snapshot.pavilions.map(({ code, name, entries }) => {
    const capacity = capacities[code];
    const series = presenceSeries(entries, dwell);
    const presence = series.length ? series[series.length - 1] : null;
    return {
      code, name, capacity, series, presence,
      percent: presence === null ? null : fillPercent(presence, capacity),
      over: presence !== null && isOverThreshold(presence, capacity),
      trend: trendOf(series, capacity),
      peak: peakOf(series),
      entriesTotal: entries.length ? entries.reduce((a, b) => a + b, 0) : null,
    };
  });
}

export const alertsOf = (views: PavilionView[]) =>
  views.filter((v) => v.over).sort((a, b) => b.presence! / b.capacity - a.presence! / a.capacity);
```

- [ ] **Step 4: Test.** Run: `npx ng test --watch=false`. Expected: PASS.

- [ ] **Step 5: Commit** — `git add frontend/src/app/staff` — "BID-05: regole di affollamento e simulazione della giornata"

---

### Task 3: Accesso, cornice, stato dei dati e comandi

**Files:**
- Create: `staff/staff-login-page.ts`, `staff/staff-shell.ts`, `staff/data-status.ts`, `staff/crowd-page.ts`, `staff/entries-page.ts`, `staff/stands-page.ts` (le tre pagine con il solo titolo, completate nei Task 5 e 6)
- Modify: `app.routes.ts`, `auth/login-page.ts`
- Test: `staff/staff-access.spec.ts`

**Interfaces:**
- Consumes: `AuthService.loginStaff`, `areaGuard`, `guestGuard`, `homePath`, `NOTICE_MESSAGES`, `Simulation`, `OPS_SOURCE`, `dataStatus`, `stepTime`.
- Produces: `parseOperatorName(text): string | null`; `<app-data-status />`; `statusText(status, step): string`; classi `CrowdPage`, `EntriesPage`, `StandsPage`; rotte `/staff/accesso`, `/staff/affollamento`, `/staff/ingressi`, `/staff/stand`.

- [ ] **Step 1: Scrivere i test**

`staff/staff-access.spec.ts`:

```ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../app';
import { routes } from '../app.routes';
import { authInterceptor } from '../auth/auth.interceptor';
import { SessionStore, exhibitorUser, staffUser } from '../auth/session.store';
import { CHANNEL_FACTORY } from '../auth/tab-sync';
import { statusText } from './data-status';
import { Simulation } from './simulation';
import { StaffLoginPage, parseOperatorName } from './staff-login-page';

describe('area staff', () => {
  let session: SessionStore;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: CHANNEL_FACTORY, useValue: () => ({ onmessage: null, postMessage() {}, close() {} }) },
      ],
    });
    session = TestBed.inject(SessionStore);
    router = TestBed.inject(Router);
  });

  afterEach(() => TestBed.inject(Simulation).reset());

  it('nome operatore: spazi tolti, solo minuscole, numeri, punto e trattino', () => {
    expect(parseOperatorName('  mario.rossi-2 ')).toBe('mario.rossi-2');
    expect(parseOperatorName('espositore-1')).toBe('espositore-1'); // il sub diventa staff-espositore-1
    for (const bad of ['', 'ab', 'Mario', 'due parole', 'a'.repeat(31), 'nome_con_underscore']) {
      expect(parseOperatorName(bad)).toBeNull();
    }
  });

  it('un nome non valido mostra un messaggio e non invia richieste', async () => {
    const fixture = TestBed.createComponent(StaffLoginPage);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector('input')!.value = 'Mario';
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(element.textContent).toContain('da 3 a 30 caratteri');
    TestBed.inject(HttpTestingController).verify();
  });

  it('senza sessione le pagine staff portano all’accesso staff', async () => {
    for (const path of ['/staff/affollamento', '/staff/ingressi', '/staff/stand', '/staff']) {
      await router.navigateByUrl(path);
      expect(router.url).toBe('/staff/accesso');
    }
  });

  it('le due aree non si aprono a vicenda', async () => {
    session.start('t', exhibitorUser(7));
    await router.navigateByUrl('/staff/affollamento');
    expect(router.url).toBe('/riepilogo');
    session.clear('logged-out');
    session.start('t', staffUser('mario'));
    await router.navigateByUrl('/contratto');
    expect(router.url).toBe('/staff/affollamento');
  });

  it('finita la sessione staff si torna all’accesso staff', async () => {
    const fixture = TestBed.createComponent(App);
    session.start('t', staffUser('mario'));
    await router.navigateByUrl('/staff/affollamento');
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('staff-mario');
    expect(TestBed.inject(Simulation).running()).toBe(true);
    session.clear('ended');
    await fixture.whenStable();
    expect(router.url).toBe('/staff/accesso');
    expect(TestBed.inject(Simulation).running()).toBe(false);
  });

  it('testi dello stato dei dati', () => {
    expect(statusText('current', 14)).toBe('Aggiornato alle 12:30 (ora simulata)');
    expect(statusText('paused', 14)).toBe('Simulazione in pausa. Dati fermi alle 12:30');
    expect(statusText('stale', 14)).toBe('Dati non aggiornati dalle 12:30');
    expect(statusText('stale', 0)).toBe('Dati non aggiornati: nessun dato ricevuto');
    expect(statusText('paused', 0)).toBe('Simulazione in pausa: nessun dato ricevuto');
    expect(statusText('finished', 34)).toBe('Giornata simulata conclusa. Ultimi dati alle 17:30');
    expect(statusText('waiting', 0)).toBe('In attesa dei dati');
  });
});
```

- [ ] **Step 2: Verificare il fallimento.** Run: `npx ng test --watch=false`. Expected: moduli mancanti.

- [ ] **Step 3: Scrivere il codice**

`staff/staff-login-page.ts`:

```ts
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { homePath } from '../auth/areas';
import { AuthService } from '../auth/auth.service';
import { NOTICE_MESSAGES } from '../auth/messages';
import { SessionStore } from '../auth/session.store';

export function parseOperatorName(text: string): string | null {
  const value = text.trim();
  return /^[a-z0-9.-]{3,30}$/.test(value) ? value : null;
}

@Component({
  selector: 'app-staff-login-page',
  imports: [RouterLink],
  template: `
    <main class="center">
      <form class="panel login" (submit)="submit($event, field.value)">
        <h1>Dashboard staff</h1>
        <p class="warning"><strong>Accesso di prova.</strong> Non chiede una password: serve solo per lo sviluppo.</p>
        @if (session.notice(); as notice) {
          <p role="status">{{ messages[notice] }}</p>
        }
        <label for="operator">Nome dell’operatore</label>
        <input #field id="operator" autocomplete="off" />
        <p class="hint">Ogni persona usa un nome diverso.</p>
        @if (invalid()) {
          <p role="alert">Usa da 3 a 30 caratteri: lettere minuscole, numeri, punto o trattino.</p>
        }
        <button class="primary" type="submit" [disabled]="busy()">Entra</button>
        <a routerLink="/accesso">Accesso espositori</a>
      </form>
    </main>
  `,
})
export class StaffLoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly session = inject(SessionStore);
  readonly messages = NOTICE_MESSAGES;
  readonly busy = signal(false);
  readonly invalid = signal(false);

  async submit(event: Event, text: string): Promise<void> {
    event.preventDefault();
    const name = parseOperatorName(text);
    this.invalid.set(name === null);
    if (name === null || this.busy()) return;
    this.busy.set(true);
    const entered = await this.auth.loginStaff(name);
    this.busy.set(false);
    if (entered) await this.router.navigateByUrl(homePath('staff'));
  }
}
```

`auth/login-page.ts`: importare `RouterLink` (aggiungere `imports: [RouterLink]` al componente) e, dopo il pulsante, `<a routerLink="/staff/accesso">Accesso staff</a>`. Il test esistente `ID espositore` non cambia.

`staff/data-status.ts`:

```ts
import { Component, computed, inject } from '@angular/core';
import { DemoBadge } from '../shared/ui';
import { OPS_SOURCE } from './ops-source';
import { DataStatus, dataStatus, stepTime } from './rules';

export function statusText(status: DataStatus, step: number): string {
  if (status === 'waiting') return 'In attesa dei dati';
  if (step === 0) {
    return status === 'paused' ? 'Simulazione in pausa: nessun dato ricevuto' : 'Dati non aggiornati: nessun dato ricevuto';
  }
  const time = stepTime(step);
  return {
    current: `Aggiornato alle ${time} (ora simulata)`,
    paused: `Simulazione in pausa. Dati fermi alle ${time}`,
    stale: `Dati non aggiornati dalle ${time}`,
    finished: `Giornata simulata conclusa. Ultimi dati alle ${time}`,
  }[status];
}

const ICONS: Record<DataStatus, string> = { waiting: '…', current: '●', paused: '❚❚', stale: '⚠', finished: '■' };

@Component({
  selector: 'app-data-status',
  imports: [DemoBadge],
  template: `
    <p class="data-status" [class.not-current]="status() !== 'current'" role="status">
      <span aria-hidden="true">{{ icons[status()] }}</span>
      <strong>{{ text() }}</strong>
      @if (source.demo) { <app-demo-badge /> }
    </p>
  `,
})
export class DataStatusBar {
  readonly source = inject(OPS_SOURCE);
  readonly icons = ICONS;
  readonly status = computed(() => dataStatus({ step: this.source.snapshot().step, ...this.source.feed() }));
  readonly text = computed(() => statusText(this.status(), this.source.snapshot().step));
}
```

`staff/staff-shell.ts`:

```ts
import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { SessionStore } from '../auth/session.store';
import { DataStatusBar } from './data-status';
import { Simulation } from './simulation';

@Component({
  selector: 'app-staff-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DataStatusBar],
  template: `
    @if (session.status() === 'authenticated') {
      <header class="topbar">
        <strong>{{ operator() }}</strong>
        <nav class="pills" aria-label="Sezioni">
          <a routerLink="/staff/affollamento" routerLinkActive="active" ariaCurrentWhenActive="page">Affollamento</a>
          <a routerLink="/staff/ingressi" routerLinkActive="active" ariaCurrentWhenActive="page">Ingressi e andamento</a>
          <a routerLink="/staff/stand" routerLinkActive="active" ariaCurrentWhenActive="page">Stand</a>
        </nav>
        <button type="button" (click)="auth.logout()">Esci</button>
      </header>
      <main class="content">
        <app-data-status />
        <router-outlet />
        <section class="sim-controls" aria-labelledby="sim-title">
          <h2 id="sim-title">Comandi della simulazione</h2>
          <p class="hint">Servono solo per la demo: la giornata è inventata.</p>
          <button type="button" (click)="simulation.togglePause()">{{ simulation.feed().paused ? 'Riprendi' : 'Pausa' }}</button>
          <button type="button" (click)="simulation.restart()">Ricomincia</button>
          <button type="button" (click)="simulation.toggleInterrupt()">
            {{ simulation.interrupted() ? 'Riattiva aggiornamenti' : 'Interrompi aggiornamenti' }}
          </button>
        </section>
      </main>
    }
  `,
})
export class StaffShell implements OnInit {
  readonly auth = inject(AuthService);
  readonly session = inject(SessionStore);
  readonly simulation = inject(Simulation);
  readonly operator = computed(() => (this.session.status() === 'authenticated' ? this.session.user?.name : ''));

  ngOnInit(): void {
    this.simulation.start();
  }
}
```

Pagine provvisorie: `staff/crowd-page.ts`

```ts
import { Component } from '@angular/core';

@Component({ selector: 'app-crowd-page', template: `<h1>Affollamento</h1>` })
export class CrowdPage {}
```

`staff/entries-page.ts`

```ts
import { Component } from '@angular/core';

@Component({ selector: 'app-entries-page', template: `<h1>Ingressi e andamento</h1>` })
export class EntriesPage {}
```

`staff/stands-page.ts`

```ts
import { Component } from '@angular/core';

@Component({ selector: 'app-stands-page', template: `<h1>Stand</h1>` })
export class StandsPage {}
```

In `app.routes.ts`, **prima** della rotta `''` del portale (importare le classi):

```ts
  { path: 'staff/accesso', component: StaffLoginPage, canActivate: [guestGuard('staff')] },
  {
    path: 'staff',
    component: StaffShell,
    canActivate: [areaGuard('staff')],
    canActivateChild: [areaGuard('staff')],
    children: [
      { path: 'affollamento', component: CrowdPage },
      { path: 'ingressi', component: EntriesPage },
      { path: 'stand', component: StandsPage },
      { path: '', pathMatch: 'full', redirectTo: 'affollamento' },
    ],
  },
```

- [ ] **Step 4: Test e build.** Expected: tutti passano.
- [ ] **Step 5: Commit** — `git add frontend/src/app` — "BID-05: accesso dello staff, cornice, stato dei dati e comandi della simulazione"

---

### Task 4: Avvisi di sessione

**Files:**
- Create: `staff/session-warnings.ts`, `staff/session-warnings.spec.ts`
- Modify: `auth/inactivity.ts`, `staff/staff-shell.ts`

**Interfaces:**
- Consumes: `SessionStore.expiresAt`, `InactivityWatcher`.
- Produces: `InactivityWatcher.idleWarning: Signal<boolean>`, costante `IDLE_WARNING_MS`; `EXPIRY_WARNING_MS`; `<app-session-warnings />`.

- [ ] **Step 1: Scrivere i test**

`staff/session-warnings.spec.ts`:

```ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../auth/auth.interceptor';
import { IDLE_WARNING_MS, InactivityWatcher } from '../auth/inactivity';
import { SessionStore, staffUser } from '../auth/session.store';
import { CHANNEL_FACTORY, ChannelLike } from '../auth/tab-sync';
import { SessionWarnings } from './session-warnings';

const MINUTE = 60_000;

describe('avvisi di sessione', () => {
  let session: SessionStore;
  let server: HttpTestingController;
  let watcher: InactivityWatcher;
  let channel: ChannelLike;

  beforeEach(() => {
    vi.useFakeTimers();
    channel = { onmessage: null, postMessage: () => {}, close: () => {} };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: CHANNEL_FACTORY, useValue: () => channel },
      ],
    });
    session = TestBed.inject(SessionStore);
    server = TestBed.inject(HttpTestingController);
    session.start('t', staffUser('mario'), 3600);
    watcher = TestBed.inject(InactivityWatcher);
    watcher.start();
  });

  afterEach(() => {
    watcher.stop();
    vi.useRealTimers();
  });

  it('dopo 14 minuti fermi compare l’avviso', () => {
    vi.advanceTimersByTime(IDLE_WARNING_MS - 5_000);
    expect(watcher.idleWarning()).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(watcher.idleWarning()).toBe(true);
    server.expectNone('/api/v1/auth/logout');
  });

  it('un’attività lo chiude e invia subito GET /me', () => {
    vi.advanceTimersByTime(IDLE_WARNING_MS + 5_000);
    document.dispatchEvent(new Event('mousemove'));
    expect(watcher.idleWarning()).toBe(false);
    server.expectOne('/api/v1/me').flush({});
  });

  it('anche l’attività in un’altra scheda lo chiude e tiene viva questa sessione', () => {
    vi.advanceTimersByTime(IDLE_WARNING_MS + 5_000);
    channel.onmessage!({ data: { type: 'activity', user: 'staff-mario' } });
    expect(watcher.idleWarning()).toBe(false);
    server.expectOne('/api/v1/me').flush({});
  });

  it('senza attività al 15° minuto avviene il logout e l’avviso sparisce', () => {
    vi.advanceTimersByTime(15 * MINUTE + 5_000);
    server.expectOne('/api/v1/auth/logout');
    expect(session.status()).toBe('logout-pending');
    watcher.stop();
    expect(watcher.idleWarning()).toBe(false);
  });

  it('i messaggi: inattività, e fine sessione 5 minuti prima', async () => {
    const fixture = TestBed.createComponent(SessionWarnings);
    const text = async () => {
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).textContent!;
    };
    expect(await text()).not.toContain('esci per inattività');
    vi.advanceTimersByTime(IDLE_WARNING_MS + 5_000);
    expect(await text()).toContain('muovi il mouse per restare collegato');
    watcher.stop();
    session.start('t', staffUser('mario'), 6 * 60);
    vi.advanceTimersByTime(30_000);
    expect(await text()).not.toContain('La sessione termina');
    vi.advanceTimersByTime(MINUTE);
    expect(await text()).toMatch(/La sessione termina alle \d{2}:\d{2}: poi servirà rifare l’accesso/);
    fixture.destroy();
  });
});
```

- [ ] **Step 2: Verificare il fallimento.**

- [ ] **Step 3: Implementare**

In `auth/inactivity.ts`: importare `signal`; aggiungere la costante e il segnale, e aggiornare le parti seguenti.

```ts
export const IDLE_WARNING_MS = 14 * 60_000;
```

```ts
  /** Vero nell'ultimo minuto prima dell'uscita per inattività. */
  readonly idleWarning = signal(false);
```

`markActive` diventa:

```ts
  private markActive(): void {
    this.lastActivity = Date.now();
    this.activeSincePing = true;
    if (this.idleWarning()) {
      // Chiudendo l'avviso si avvisa subito il server, senza aspettare il segnale periodico.
      this.idleWarning.set(false);
      this.ping();
    }
  }

  private ping(): void {
    this.activeSincePing = false;
    this.lastPing = Date.now();
    this.http.get(`${API}/me`).subscribe({ error: () => {} });
  }
```

`check` diventa:

```ts
  private check(): void {
    if (this.expired()) {
      void this.auth.logout();
      return;
    }
    this.idleWarning.set(Date.now() - this.lastActivity >= IDLE_WARNING_MS);
    if (this.activeSincePing && Date.now() - this.lastPing >= PING_EVERY_MS) this.ping();
  }
```

In `stop()` aggiungere `this.idleWarning.set(false);`.

`staff/session-warnings.ts`:

```ts
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { InactivityWatcher } from '../auth/inactivity';
import { SessionStore } from '../auth/session.store';

export const EXPIRY_WARNING_MS = 5 * 60_000;

@Component({
  selector: 'app-session-warnings',
  template: `
    <div aria-live="assertive">
      @if (watcher.idleWarning()) {
        <p class="session-warning"><span aria-hidden="true">⚠</span>
          Tra un minuto esci per inattività: muovi il mouse per restare collegato.</p>
      }
      @if (endsAt(); as time) {
        <p class="session-warning"><span aria-hidden="true">⚠</span>
          La sessione termina alle {{ time }}: poi servirà rifare l’accesso.</p>
      }
    </div>
  `,
})
export class SessionWarnings implements OnDestroy {
  readonly watcher = inject(InactivityWatcher);
  private readonly session = inject(SessionStore);
  private readonly now = signal(Date.now());
  private readonly timer = setInterval(() => this.now.set(Date.now()), 1_000);

  readonly endsAt = computed(() => {
    const expiresAt = this.session.expiresAt();
    if (expiresAt === null || expiresAt - this.now() > EXPIRY_WARNING_MS) return null;
    return new Date(expiresAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  });

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }
}
```

In `staff-shell.ts`: importare `SessionWarnings`, aggiungerlo a `imports` e mettere `<app-session-warnings />` come primo elemento di `<main class="content">`.

- [ ] **Step 4: Test e build.** Expected: tutti passano, compresi quelli di inattività esistenti.
- [ ] **Step 5: Commit** — `git add frontend/src/app` — "BID-05: avvisi prima dell'uscita per inattivita e della scadenza"

---

### Task 5: Pagina Affollamento

**Files:**
- Modify: `staff/crowd-page.ts`
- Test: `staff/crowd-page.spec.ts`
- Create: `staff/fake-source.ts` (solo per i test)

**Interfaces:**
- Consumes: `OPS_SOURCE`, `StaffSettings`, `pavilionViews`, `alertsOf`, `dataStatus`, `stepTime`, `DWELL_OPTIONS`.
- Produces: `fakeSource(): { source: OpsSource; set(step: number, feed?: Partial<Feed>): void }`.

- [ ] **Step 1: Scrivere sorgente finta e test**

`staff/fake-source.ts`:

```ts
import { signal } from '@angular/core';
import { DEMO_HALL_ENTRIES, DEMO_PAVILIONS, DEMO_STANDS } from './demo-day';
import { Feed, OpsSnapshot, OpsSource } from './ops-source';

/** Per i test: la giornata di prova fermata al passo voluto. */
export function fakeSource() {
  const at = (step: number): OpsSnapshot => ({
    step,
    pavilions: DEMO_PAVILIONS.map((p) => ({ ...p, entries: p.entries.slice(0, step) })),
    hallEntries: DEMO_HALL_ENTRIES.slice(0, step),
    stands: DEMO_STANDS.map((s) => ({ code: s.code, visits: s.visits.slice(0, step) })),
  });
  const idle: Feed = { paused: false, finished: false, missed: 0 };
  const snapshot = signal(at(0));
  const feed = signal(idle);
  const source: OpsSource = { demo: true, snapshot, feed };
  return {
    source,
    set(step: number, changes: Partial<Feed> = {}) {
      snapshot.set(at(step));
      feed.set({ ...idle, ...changes });
    },
  };
}
```

`staff/crowd-page.spec.ts`:

```ts
import { TestBed } from '@angular/core/testing';
import { CrowdPage } from './crowd-page';
import { fakeSource } from './fake-source';
import { OPS_SOURCE } from './ops-source';

const ALL_CLEAR = 'Nessun padiglione al 90% o oltre';

describe('pagina Affollamento', () => {
  async function render() {
    const fake = fakeSource();
    TestBed.configureTestingModule({ providers: [{ provide: OPS_SOURCE, useValue: fake.source }] });
    const fixture = TestBed.createComponent(CrowdPage);
    const element = fixture.nativeElement as HTMLElement;
    const show = async (step: number, changes = {}) => {
      fake.set(step, changes);
      await fixture.whenStable();
      return element.textContent!.replace(/\s+/g, ' ');
    };
    const type = async (selector: string, value: string) => {
      const input = element.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      return element.textContent!.replace(/\s+/g, ' ');
    };
    return { element, show, type, fixture };
  }

  it('senza dati: trattini, spiegazione e nessuna rassicurazione', async () => {
    const { show } = await render();
    const text = await show(0);
    expect(text).toContain('In attesa dei dati');
    expect(text).toContain('—');
    expect(text).not.toContain(ALL_CLEAR);
  });

  it('dati aggiornati senza avvisi: lo dice con l’ora della stima', async () => {
    const { show } = await render();
    expect(await show(5)).toContain(`${ALL_CLEAR} (stima delle 10:15)`);
  });

  it('allarme con icona e scritta, percentuale oltre 100', async () => {
    const { show, element } = await render();
    const text = await show(14);
    expect(text).toContain('105%');
    expect(text).toContain('950 presenze stimate su 900');
    expect(text).toContain('ALLARME');
    expect(element.querySelectorAll('.pavilion.over').length).toBe(1);
    expect(element.querySelector('.alerts')!.textContent).toContain('Padiglione 2');
    expect(text).not.toContain(ALL_CLEAR);
  });

  it('i padiglioni non sono sommati e la stima è dichiarata', async () => {
    const { show } = await render();
    const text = await show(14);
    expect(text).toContain('Presenze stimate');
    expect(text).toContain('non si sommano');
    expect(text).not.toMatch(/totale/i);
  });

  it('fuori da "Aggiornato" non dice mai che va tutto bene, ma tiene gli avvisi con l’ora', async () => {
    const { show } = await render();
    for (const changes of [{ paused: true }, { missed: 3 }, { finished: true }]) {
      expect(await show(5, changes)).not.toContain(ALL_CLEAR);
      const over = await show(14, changes);
      expect(over).toContain('ALLARME');
      expect(over).toContain('dati delle 12:30');
    }
  });

  it('capienza abbassata a dati fermi: l’avviso compare, senza presentarlo come attuale', async () => {
    const { show, type } = await render();
    await show(5, { missed: 3 });
    const text = await type('#capacity-P1', '100');
    expect(text).toContain('ALLARME');
    expect(text).toContain('dati delle 10:15');
    expect(text).not.toContain(ALL_CLEAR);
  });

  it('capienza non valida: messaggio e valore precedente', async () => {
    const { show, type, element } = await render();
    await show(14);
    const text = await type('#capacity-P2', '12.5');
    expect(text).toContain('numero intero da 1 a 100000');
    expect(element.querySelector<HTMLInputElement>('#capacity-P2')!.value).toBe('900');
    expect(text).toContain('Capienze di prova, valide solo su questa schermata');
  });

  it('cambiando la permanenza le stime si ricalcolano', async () => {
    const { show, element, fixture } = await render();
    await show(14);
    const select = element.querySelector<HTMLSelectElement>('#dwell')!;
    select.value = '15';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(element.textContent!.replace(/\s+/g, ' ')).toContain('150 presenze stimate su 900');
  });
});
```

- [ ] **Step 2: Verificare il fallimento.**

- [ ] **Step 3: Scrivere la pagina**

`staff/crowd-page.ts`:

```ts
import { Component, computed, inject, signal } from '@angular/core';
import { DASH, decimal } from '../format/format';
import { OPS_SOURCE, PavilionCode } from './ops-source';
import { DWELL_OPTIONS, MAX_CAPACITY, Trend, dataStatus, stepTime } from './rules';
import { StaffSettings } from './settings';
import { alertsOf, pavilionViews } from './views';

const TRENDS = { up: '↑ in aumento', down: '↓ in calo', stable: '→ stabile' };

@Component({
  selector: 'app-crowd-page',
  template: `
    <h1>Affollamento</h1>
    <p class="hint">Presenze stimate: persone entrate negli ultimi {{ settings.dwell() }} minuti. I padiglioni non si sommano.</p>

    <section class="alerts" aria-live="assertive">
      @for (view of alerts(); track view.code) {
        <p class="alert-line"><span aria-hidden="true">⚠</span>
          <strong>ALLARME {{ view.name }}: {{ view.percent }}%</strong>
          @if (status() !== 'current') { <span>(dati delle {{ time() }})</span> }
        </p>
      } @empty {
        @if (status() === 'current') {
          <p class="all-clear">Nessun padiglione al 90% o oltre (stima delle {{ time() }})</p>
        } @else {
          <p class="panel">La situazione attuale non è nota.</p>
        }
      }
    </section>

    <div class="pavilions">
      @for (view of views(); track view.code) {
        <section class="panel pavilion" [class.over]="view.over">
          <h2>{{ view.name }}</h2>
          <p class="huge">{{ view.percent === null ? dash : view.percent + '%' }}</p>
          @if (view.over) { <p class="alarm-tag"><span aria-hidden="true">⚠</span> ALLARME: 90% o oltre</p> }
          @if (view.presence === null) {
            <p class="hint">Dato non disponibile: nessuna stima ricevuta.</p>
          } @else {
            <p><strong>{{ decimal(view.presence) }}</strong> presenze stimate su {{ decimal(view.capacity) }}</p>
            <p>Ultima mezz’ora: {{ trend(view.trend) }}</p>
          }
        </section>
      }
    </div>

    <section class="panel">
      <h2>Impostazioni di prova</h2>
      <p class="warning"><strong>Capienze di prova, valide solo su questa schermata.</strong> I valori iniziali sono inventati.</p>
      <div class="settings">
        @for (view of views(); track view.code) {
          <label [for]="'capacity-' + view.code">Capienza {{ view.name }}
            <input [id]="'capacity-' + view.code" inputmode="numeric" [value]="view.capacity"
              (change)="setCapacity(view.code, $event)" />
          </label>
        }
        <label for="dwell">Permanenza ipotizzata (minuti)
          <select id="dwell" (change)="setDwell($event)">
            @for (option of dwellOptions; track option) {
              <option [value]="option" [selected]="option === settings.dwell()">{{ option }}</option>
            }
          </select>
        </label>
      </div>
      @if (invalid()) { <p role="alert">La capienza deve essere un numero intero da 1 a {{ maxCapacity }}.</p> }
    </section>
  `,
})
export class CrowdPage {
  private readonly source = inject(OPS_SOURCE);
  readonly settings = inject(StaffSettings);
  readonly dash = DASH;
  readonly decimal = decimal;
  readonly dwellOptions = DWELL_OPTIONS;
  readonly maxCapacity = MAX_CAPACITY;
  readonly invalid = signal(false);

  readonly status = computed(() => dataStatus({ step: this.source.snapshot().step, ...this.source.feed() }));
  readonly time = computed(() => (this.source.snapshot().step ? stepTime(this.source.snapshot().step) : DASH));
  readonly views = computed(() =>
    pavilionViews(this.source.snapshot(), this.settings.capacities(), this.settings.dwell()));
  readonly alerts = computed(() => alertsOf(this.views()));

  trend(trend: Trend): string {
    return trend ? TRENDS[trend] : `${DASH} (non disponibile)`;
  }

  setCapacity(code: PavilionCode, event: Event): void {
    const input = event.target as HTMLInputElement;
    const accepted = this.settings.setCapacity(code, input.value);
    this.invalid.set(!accepted);
    input.value = String(this.settings.capacities()[code]);
  }

  setDwell(event: Event): void {
    this.settings.setDwell(Number((event.target as HTMLSelectElement).value));
  }
}
```

- [ ] **Step 4: Test e build.** Expected: tutti passano.
- [ ] **Step 5: Commit** — `git add frontend/src/app/staff` — "BID-05: pagina Affollamento"

---

### Task 6: Ingressi, andamento, stand e stile

**Files:**
- Modify: `staff/entries-page.ts`, `staff/stands-page.ts`, `frontend/src/styles.css`
- Test: `staff/other-pages.spec.ts`

**Interfaces:**
- Consumes: `OPS_SOURCE`, `StaffSettings`, `pavilionViews`, `stepTime`, `decimal`, `DASH`, `fakeSource`.

- [ ] **Step 1: Scrivere i test**

`staff/other-pages.spec.ts`:

```ts
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EntriesPage } from './entries-page';
import { fakeSource } from './fake-source';
import { OPS_SOURCE } from './ops-source';
import { StandsPage } from './stands-page';

describe('Ingressi e Stand', () => {
  async function render(page: Type<unknown>, step: number) {
    const fake = fakeSource();
    fake.set(step);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: OPS_SOURCE, useValue: fake.source }] });
    const fixture = TestBed.createComponent(page);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { element, text: element.textContent!.replace(/\s+/g, ' ') };
  }

  it('ingressi in fiera, per padiglione e picco con l’ora', async () => {
    const { text, element } = await render(EntriesPage, 34);
    expect(text).toMatch(/Ingressi in fiera fino alle 17:30\s*4\.?695/);
    expect(text).toContain('persone contate una volta al giorno');
    expect(text).toContain('Picco stimato: 950 alle 12:30');
    expect(text).not.toMatch(/totale/i);
    expect(element.querySelectorAll('svg polyline').length).toBe(3);
    expect(element.querySelectorAll('tbody tr').length).toBe(34);
  });

  it('ingressi senza dati: trattini e spiegazione, nessun grafico', async () => {
    const { text, element } = await render(EntriesPage, 0);
    expect(text).toContain('—');
    expect(text).toContain('Dato non disponibile');
    expect(element.querySelector('svg')).toBeNull();
  });

  it('stand in ordine di visite, visite per ora e nota', async () => {
    const { text, element } = await render(StandsPage, 5);
    const rows = [...element.querySelectorAll('.ranking tbody tr')].map((r) => r.querySelector('th')!.textContent!.trim());
    expect(rows[0]).toBe('DEMO-01');
    expect(rows.length).toBe(6);
    expect(text).toContain('Una visita non è un contatto');
    expect(element.querySelectorAll('.bars li').length).toBe(2);
  });

  it('stand senza dati', async () => {
    expect((await render(StandsPage, 0)).text).toContain('Nessun dato disponibile');
  });
});
```

- [ ] **Step 2: Verificare il fallimento.**

- [ ] **Step 3: Scrivere le pagine**

`staff/entries-page.ts`:

```ts
import { Component, computed, inject } from '@angular/core';
import { DASH, decimal } from '../format/format';
import { OPS_SOURCE } from './ops-source';
import { DAY_STEPS, stepTime } from './rules';
import { StaffSettings } from './settings';
import { pavilionViews } from './views';

const WIDTH = 660;
const HEIGHT = 200;
const DASHES = ['', '8 5', '2 4']; // le linee si distinguono anche senza colore

@Component({
  selector: 'app-entries-page',
  template: `
    <h1>Ingressi e andamento</h1>
    <div class="tiles">
      <section class="panel tile">
        <h2>Ingressi in fiera fino alle {{ time() }}</h2>
        <p class="big">{{ hall() === null ? dash : decimal(hall()) }}</p>
        <p class="hint">
          @if (hall() === null) { Dato non disponibile. }
          Dati inventati: persone contate una volta al giorno (un Family conta le persone, fino a quattro).
        </p>
      </section>
      @for (view of views(); track view.code) {
        <section class="panel tile">
          <h2>Ingressi ai varchi · {{ view.name }}</h2>
          <p class="big">{{ view.entriesTotal === null ? dash : decimal(view.entriesTotal) }}</p>
          <p class="hint">
            @if (view.peak; as peak) { Picco stimato: {{ decimal(peak.value) }} alle {{ stepTime(peak.step) }} }
            @else { Dato non disponibile. }
          </p>
        </section>
      }
    </div>

    @if (rows().length) {
      <section class="panel">
        <h2>Presenze stimate nella giornata</h2>
        <p class="hint">Ogni linea è un padiglione: i padiglioni non si sommano.</p>
        <svg class="chart" [attr.viewBox]="'0 0 ' + width + ' ' + height" role="img"
          aria-label="Grafico delle presenze stimate; gli stessi valori sono nella tabella qui sotto">
          @for (line of lines(); track line.code) {
            <polyline [attr.points]="line.points" [attr.stroke-dasharray]="line.dash" />
          }
        </svg>
        <ul class="legend">
          @for (line of lines(); track line.code) {
            <li>
              <svg width="36" height="8" aria-hidden="true">
                <line x1="0" y1="4" x2="36" y2="4" [attr.stroke-dasharray]="line.dash" />
              </svg>
              {{ line.code }}
            </li>
          }
        </ul>
        <details>
          <summary>Valori in tabella</summary>
          <table>
            <thead>
              <tr><th scope="col">Ora</th>@for (view of views(); track view.code) { <th scope="col">{{ view.name }} (stima)</th> }</tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.time) {
                <tr><th scope="row">{{ row.time }}</th>@for (value of row.values; track $index) { <td>{{ decimal(value) }}</td> }</tr>
              }
            </tbody>
          </table>
        </details>
      </section>
    }
  `,
})
export class EntriesPage {
  private readonly source = inject(OPS_SOURCE);
  private readonly settings = inject(StaffSettings);
  readonly dash = DASH;
  readonly decimal = decimal;
  readonly stepTime = stepTime;
  readonly width = WIDTH;
  readonly height = HEIGHT;

  readonly views = computed(() =>
    pavilionViews(this.source.snapshot(), this.settings.capacities(), this.settings.dwell()));
  readonly time = computed(() => (this.source.snapshot().step ? stepTime(this.source.snapshot().step) : DASH));
  readonly hall = computed(() => {
    const entries = this.source.snapshot().hallEntries;
    return entries.length ? entries.reduce((a, b) => a + b, 0) : null;
  });
  readonly lines = computed(() => {
    const top = Math.max(1, ...this.views().flatMap((v) => v.series));
    return this.views().map((view, index) => ({
      code: view.code,
      dash: DASHES[index % DASHES.length],
      points: view.series
        .map((value, i) => `${(i / (DAY_STEPS - 1)) * WIDTH},${HEIGHT - (value / top) * (HEIGHT - 6) - 3}`)
        .join(' '),
    }));
  });
  readonly rows = computed(() =>
    Array.from({ length: this.source.snapshot().step }, (_, i) => ({
      time: stepTime(i + 1),
      values: this.views().map((view) => view.series[i]),
    })));
}
```

`staff/stands-page.ts`:

```ts
import { Component, computed, inject } from '@angular/core';
import { decimal } from '../format/format';
import { StateBox } from '../shared/ui';
import { OPS_SOURCE } from './ops-source';
import { STEP_MINUTES } from './rules';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

@Component({
  selector: 'app-stands-page',
  imports: [StateBox],
  template: `
    <h1>Stand</h1>
    <p class="hint">Solo numeri complessivi, con stand inventati. Una visita non è un contatto.</p>
    @if (!hours().length) {
      <app-state-box kind="empty" />
    } @else {
      <section class="panel">
        <h2>Visite per ora, tutti gli stand</h2>
        <ul class="bars">
          @for (slot of hours(); track slot.hour) {
            <li>
              <span>dalle {{ slot.hour }}:00</span>
              <span class="bar" aria-hidden="true"><i [style.width.%]="(slot.visits / peak()) * 100"></i></span>
              <strong>{{ decimal(slot.visits) }}</strong>
            </li>
          }
        </ul>
        <p class="hint">L’ora in corso è parziale.</p>
      </section>
      <section class="panel ranking">
        <h2>Stand più visitati</h2>
        <table>
          <thead><tr><th scope="col">Stand</th><th scope="col">Visite</th></tr></thead>
          <tbody>
            @for (row of ranking(); track row.code) {
              <tr><th scope="row">{{ row.code }}</th><td>{{ decimal(row.visits) }}</td></tr>
            }
          </tbody>
        </table>
      </section>
    }
  `,
})
export class StandsPage {
  private readonly source = inject(OPS_SOURCE);
  readonly decimal = decimal;

  readonly ranking = computed(() =>
    this.source.snapshot().step === 0
      ? []
      : this.source.snapshot().stands
          .map((s) => ({ code: s.code, visits: sum(s.visits) }))
          .sort((a, b) => b.visits - a.visits || a.code.localeCompare(b.code)));

  readonly hours = computed(() => {
    const { stands, step } = this.source.snapshot();
    const totals = new Map<number, number>();
    for (let i = 0; i < step; i++) {
      const hour = Math.floor((9 * 60 + i * STEP_MINUTES) / 60);
      totals.set(hour, (totals.get(hour) ?? 0) + sum(stands.map((s) => s.visits[i])));
    }
    return [...totals].map(([hour, visits]) => ({ hour, visits }));
  });

  readonly peak = computed(() => Math.max(1, ...this.hours().map((h) => h.visits)));
}
```

In fondo a `styles.css`, prima delle regole `@media`:

```css
.data-status { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; }
.data-status.not-current { background: var(--ink); color: #fff; border-radius: 16px; padding: 0.75rem 1rem; }
.pavilions { display: grid; grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr)); gap: 1rem; }
.pavilion { margin-bottom: 0; }
.pavilions { margin-bottom: 1rem; }
.pavilion.over { background: var(--accent); border: 4px solid var(--ink); }
.huge { font-size: 4.5rem; line-height: 1; font-weight: 700; letter-spacing: -0.03em; margin: 0.25rem 0; }
.alarm-tag { font-weight: 800; }
.alert-line { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; font-size: 1.25rem;
  background: var(--accent); border: 3px solid var(--ink); border-radius: 16px; padding: 0.75rem 1rem; }
.all-clear { background: var(--glass); border-radius: 16px; padding: 0.75rem 1rem; font-weight: 600; }
.settings { display: flex; gap: 1rem; flex-wrap: wrap; }
.settings label { display: grid; gap: 0.35rem; }
.sim-controls { border: 2px dashed #5b6270; border-radius: 16px; padding: 0.75rem 1.25rem 1.25rem; }
.sim-controls button { margin-right: 0.5rem; }
.session-warning { background: var(--ink); color: #fff; font-weight: 700; border-radius: 16px; padding: 0.9rem 1.1rem; }
.chart { width: 100%; height: auto; }
.chart polyline { fill: none; stroke: var(--ink); stroke-width: 2.5; }
.legend { list-style: none; padding: 0; display: flex; gap: 1.5rem; }
.legend line { stroke: var(--ink); stroke-width: 2.5; }
```

- [ ] **Step 4: Test e build.** Expected: tutti passano, senza avvisi di dimensione.
- [ ] **Step 5: Commit** — `git add frontend/src` — "BID-05: pagine Ingressi e Stand e stile della dashboard"

---

### Task 7: Prova nel browser e documentazione

**Files:** `frontend/README.md`, `README.md`, `docs/06-assegnazione-task-bid.md`

- [ ] **Step 1: Avviare** un database **usa e getta** (porta 55432, disposizione di `docker-compose.yml`, account con `backend/scripts/crea-ruolo-backend.sql`), il backend con profilo `dev` e `npx ng serve`. Non usare `arcade-db`. Se il container di prova di BID-06 (`arcade-prova-portale`) esiste ancora, si può riavviare con `docker start`, aggiornando l'account. Non rimuovere container senza che Mattia lo chieda.

- [ ] **Step 2: Prova guidata** (annotare ogni esito)
1. Accesso staff con un nome valido; `Mario` rifiutato senza richieste.
2. Giornata simulata: l'avviso di P2 compare (11:45) e sparisce (dopo le 13:15); mai "Nessun padiglione" mentre c'è l'avviso.
3. "Interrompi aggiornamenti": dopo tre aggiornamenti "Dati non aggiornati"; "Pausa": stato distinto.
4. Capienza non valida e valida; permanenza cambiata.
5. Ingressi e Stand: grafico, tabella, classifica.
6. Archivi del browser e cookie senza token. Due schede dello stesso operatore e una di un espositore: "Esci" chiude solo quelle dell'operatore, che tornano a `/staff/accesso`.
7. Riuso del vecchio token dopo il logout: **401**.
8. Da staff aprire `/riepilogo` e da espositore `/staff/affollamento`: si torna alla propria area.
9. 1280 px: nessuna sovrapposizione né scorrimento orizzontale; navigazione da tastiera.

Gli avvisi a 14 minuti e a 5 minuti dalla scadenza sono provati dai test: non si aspettano nel browser, e va detto nel resoconto.

- [ ] **Step 3: Documentare.** In `frontend/README.md` aggiungere la sezione "Dashboard staff (BID-05)": percorso `/staff/accesso`, giornata **inventata** (non rilegge il 2025), capienze di prova, comandi della simulazione, come sostituire `OPS_SOURCE`. In `README.md` aggiornare la riga "Dashboard staff". In `docs/06-assegnazione-task-bid.md`, sezione BID-05, annotare cosa copre la versione secondo la tabella della sezione 1 della specifica, **senza chiudere issue**; `#33` parziale.

- [ ] **Step 4: Verifica finale:** `npx ng test --watch=false`, `npx ng build`, `git status --short`. Il backend non è cambiato: controllare con `git diff --stat origin/BID -- backend database` che sia vuoto.

- [ ] **Step 5: Commit** — `git add README.md frontend/README.md docs/06-assegnazione-task-bid.md` — "BID-05: documentazione della dashboard staff"
