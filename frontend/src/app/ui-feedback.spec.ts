import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { App } from './app';
import { appConfig } from './app.config';
import { authInterceptor } from './auth/auth.interceptor';
import { AuthService } from './auth/auth.service';
import { LoginPage } from './auth/login-page';
import { LogoutPending } from './auth/logout-pending';
import { SessionStore, exhibitorUser, staffUser } from './auth/session.store';
import { CHANNEL_FACTORY } from './auth/tab-sync';
import { PortalContract } from './data/models';
import { CONTRACTS } from './data/sources';
import { money } from './format/format';
import { ContractPage } from './pages/contract-page';
import { CrowdPage } from './staff/crowd-page';
import { EntriesPage } from './staff/entries-page';
import { fakeSource } from './staff/fake-source';
import { OPS_SOURCE } from './staff/ops-source';
import { DAY_STEPS } from './staff/rules';
import { Simulation, TICK_MS } from './staff/simulation';
import { StaffLoginPage } from './staff/staff-login-page';
import { StaffShell } from './staff/staff-shell';
import { StandsPage } from './staff/stands-page';

const channel = { onmessage: null, postMessage() {}, close() {} };
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('risposta dell’interfaccia', () => {
  let fake: ReturnType<typeof fakeSource>;

  beforeEach(() => {
    fake = fakeSource();
    TestBed.configureTestingModule({
      providers: [
        // La configurazione vera, con il backend finto.
        ...appConfig.providers,
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: OPS_SOURCE, useValue: fake.source },
        { provide: CHANNEL_FACTORY, useValue: () => channel },
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(SessionStore).clear('logged-out');
    TestBed.inject(Simulation).reset();
  });

  async function create<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const text = () => element.textContent!.replace(/\s+/g, ' ');
    return { fixture, element, text };
  }

  async function change(element: HTMLElement, selector: string, value: string, event: string) {
    const field = element.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event(event));
    await tick();
  }

  describe('logout', () => {
    it('mentre la richiesta è in corso non dice che non è confermato; dopo un errore sì', async () => {
      const session = TestBed.inject(SessionStore);
      session.start('t', staffUser('mario'));
      const { fixture, text } = await create(LogoutPending);
      const server = TestBed.inject(HttpTestingController);

      const first = TestBed.inject(AuthService).logout();
      fixture.detectChanges();
      expect(text()).toContain('Uscita in corso');
      expect(text()).not.toContain('non confermato');

      server.expectOne('/api/v1/auth/logout').error(new ProgressEvent('error'));
      await first;
      fixture.detectChanges();
      expect(text()).toContain('Logout non confermato');
      expect(text()).not.toContain('Uscita in corso');
    });

    it('un nuovo tentativo si vede, e se fallisce lo dice', async () => {
      const session = TestBed.inject(SessionStore);
      session.start('t', staffUser('mario'));
      const { fixture, element, text } = await create(LogoutPending);
      const server = TestBed.inject(HttpTestingController);
      const fail = () => server.expectOne('/api/v1/auth/logout').error(new ProgressEvent('error'));
      const first = TestBed.inject(AuthService).logout();
      fail();
      await first;
      fixture.detectChanges();
      expect(text()).not.toContain('Ancora nessuna conferma');

      element.querySelector('button')!.click();
      fixture.detectChanges();
      expect(element.querySelector('button')!.textContent).toContain('Nuovo tentativo');
      // Il titolo resta quello: il riquadro non torna indietro a "Uscita in corso".
      expect(text()).toContain('Logout non confermato');
      fail();
      await tick();
      fixture.detectChanges();
      expect(text()).toContain('Ancora nessuna conferma');
    });
  });

  describe('moduli', () => {
    it('accesso: il campo non valido è segnato, collegato al messaggio e si libera scrivendo', async () => {
      for (const [page, selector, bad] of [
        [LoginPage, '#exhibitor', 'abc'],
        [StaffLoginPage, '#operator', 'Mario'],
      ] as const) {
        const { fixture, element } = await create<unknown>(page);
        const input = element.querySelector<HTMLInputElement>(selector)!;
        input.value = bad;
        element.querySelector('form')!.dispatchEvent(new Event('submit'));
        fixture.detectChanges();
        expect(input.getAttribute('aria-invalid'), selector).toBe('true');
        const described = input.getAttribute('aria-describedby')!.split(' ');
        expect(
          described.map((id) => element.querySelector('#' + id)?.textContent).join(' '),
          selector,
        ).toMatch(/numero intero|da 3 a 30/);
        await change(element, selector, 'a', 'input');
        fixture.detectChanges();
        expect(input.getAttribute('aria-invalid'), selector).toBe('false');
        fixture.destroy();
      }
    });

    it('accesso: durante la richiesta il tasto lo dice', async () => {
      const { fixture, element } = await create(LoginPage);
      element.querySelector('input')!.value = '7';
      element.querySelector('form')!.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
      expect(element.querySelector('button')!.textContent).toContain('Accesso in corso');
      TestBed.inject(HttpTestingController)
        .expectOne('/api/v1/dev/token')
        .error(new ProgressEvent('error'));
      await tick();
      fixture.detectChanges();
      expect(element.querySelector('button')!.textContent!.trim()).toBe('Entra');
    });

    it('capienza non valida: segnato solo quel campo, e il messaggio nomina il padiglione', async () => {
      fake.set(14);
      const { fixture, element, text } = await create(CrowdPage);
      await change(element, '#capacity-P2', 'zero', 'change');
      await fixture.whenStable();
      const marked = [...element.querySelectorAll('input[aria-invalid="true"]')].map((i) => i.id);
      expect(marked).toEqual(['capacity-P2']);
      expect(text()).toContain(
        'Padiglione 2: la capienza deve essere un numero intero da 1 a 100000',
      );
      await change(element, '#capacity-P2', '800', 'change');
      await fixture.whenStable();
      expect(element.querySelectorAll('input[aria-invalid="true"]').length).toBe(0);
    });
  });

  describe('orientamento', () => {
    // Con "indietro" il browser rimette sulla scheda il titolo della voce di cronologia, ma
    // document.title resta quello di prima: riscrivere lo stesso valore non aggiorna la scheda.
    it('il titolo viene riscritto davvero anche quando il documento lo ha già', async () => {
      const router = TestBed.inject(Router);
      await create(App);
      await router.navigateByUrl('/accesso');
      const title = document.title;
      const native = Object.getOwnPropertyDescriptor(Document.prototype, 'title')!;
      const written: string[] = [];
      Object.defineProperty(document, 'title', {
        configurable: true,
        get: () => native.get!.call(document),
        set: (value: string) => {
          written.push(value);
          native.set!.call(document, value);
        },
      });
      try {
        await router.navigateByUrl('/accesso?di-nuovo');
      } finally {
        delete (document as { title?: string }).title;
      }
      expect(written.at(-1)).toBe(title);
      expect(written.some((value) => value !== title)).toBe(true);
    });

    it('ogni pagina ha un titolo proprio', async () => {
      const session = TestBed.inject(SessionStore);
      const router = TestBed.inject(Router);
      await create(App);
      const titles: string[] = [];
      const visit = async (path: string) => {
        await router.navigateByUrl(path);
        titles.push(document.title);
      };
      await visit('/accesso');
      await visit('/staff/accesso');
      session.start('t', staffUser('mario'));
      for (const path of ['/staff/affollamento', '/staff/ingressi', '/staff/stand'])
        await visit(path);
      session.clear('logged-out');
      await tick();
      session.start('t', exhibitorUser(7));
      for (const path of ['/home', '/riepilogo', '/visite', '/contratto']) await visit(path);
      expect(new Set(titles).size).toBe(9);
      for (const title of titles) expect(title).toContain('ARCADE Milano');
      expect(titles[2]).toContain('Affollamento');
    });

    it('a giornata conclusa Pausa e Interrompi non si possono premere', () => {
      vi.useFakeTimers();
      try {
        TestBed.inject(SessionStore).start('t', staffUser('mario'));
        const fixture = TestBed.createComponent(StaffShell);
        const button = (label: string) =>
          [
            ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
              '.sim-controls button',
            ),
          ].find((b) => b.textContent!.includes(label))!;
        fixture.detectChanges();
        expect(button('Pausa').disabled).toBe(false);
        vi.advanceTimersByTime(TICK_MS * DAY_STEPS);
        fixture.detectChanges();
        expect(button('Pausa').disabled).toBe(true);
        expect(button('Interrompi').disabled).toBe(true);
        expect(button('Ricomincia').disabled).toBe(false);
        TestBed.inject(Simulation).reset();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('leggibilità', () => {
    it('importi con il separatore delle migliaia anche a quattro cifre', () => {
      expect(money(9000).replace(/\s/g, ' ')).toBe('9.000,00 €');
    });

    it('un pagamento scaduto è segnato, gli altri no', async () => {
      const base: PortalContract = {
        contractId: 1,
        contractNumber: 'X',
        editionYear: 2026,
        status: 'SIGNED',
        signedOn: null,
        listAmount: 1,
        discountPct: 0,
        netAmount: 1,
        stands: null,
        depositDueOn: '2000-01-01',
        depositPaidOn: null,
        balanceDueOn: '2999-01-01',
        balancePaidOn: null,
      };
      TestBed.overrideProvider(CONTRACTS, { useValue: { demo: true, load: () => of([base]) } });
      TestBed.inject(SessionStore).start('t', exhibitorUser(7));
      const { element } = await create(ContractPage);
      const overdue = [...element.querySelectorAll('dd.overdue')].map((d) => d.textContent!.trim());
      expect(overdue.length).toBe(1);
      expect(overdue[0]).toContain('Scaduto il 01/01/2000');
    });

    it('la legenda del grafico usa i nomi dei padiglioni', async () => {
      fake.set(14);
      const { element } = await create(EntriesPage);
      const names = [...element.querySelectorAll('.legend li')].map((li) => li.textContent!.trim());
      expect(names).toEqual(['Padiglione 1', 'Padiglione 2', 'Padiglione 3']);
    });

    it('le ore degli stand si scrivono come le altre', async () => {
      fake.set(5);
      const { text } = await create(StandsPage);
      expect(text()).toContain('dalle 09:00');
    });
  });
});
