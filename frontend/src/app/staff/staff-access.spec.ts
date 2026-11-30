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
