import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { routes } from '../app.routes';
import { authInterceptor } from './auth.interceptor';
import { IDLE_LIMIT_MS, InactivityWatcher } from './inactivity';
import { LoginPage, parseExhibitorId } from './login-page';
import { reloadOnRestore } from './restore';
import { SessionStore, exhibitorUser } from './session.store';
import { CHANNEL_FACTORY } from './tab-sync';

describe('protezione delle pagine', () => {
  let session: SessionStore;
  let server: HttpTestingController;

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
    server = TestBed.inject(HttpTestingController);
  });

  it('senza sessione le pagine portano all’accesso', async () => {
    const router = TestBed.inject(Router);
    for (const path of ['/home', '/riepilogo', '/visite', '/contratto']) {
      await router.navigateByUrl(path);
      expect(router.url).toBe('/accesso');
    }
    // Un indirizzo che non esiste porta alla pagina pubblica della fiera.
    await router.navigateByUrl('/non-esiste');
    expect(router.url).toBe('/');
  });

  it('con la sessione si entra, dopo il logout non più', async () => {
    const router = TestBed.inject(Router);
    session.start('t', exhibitorUser(7));
    await router.navigateByUrl('/visite');
    expect(router.url).toBe('/visite');
    session.clear('logged-out');
    await router.navigateByUrl('/contratto');
    expect(router.url).toBe('/accesso');
  });

  it('dopo l’accesso si arriva sulla Home', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(LoginPage);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const tick = () => new Promise((resolve) => setTimeout(resolve));
    element.querySelector('input')!.value = '7';
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    server.expectOne('/api/v1/dev/token').flush({ accessToken: 'tk', expiresInSeconds: 3600 });
    await tick();
    server.expectOne('/api/v1/portal/me')
      .flush({ exhibitorId: 7, exhibitorCode: 'E', legalName: 'N', categoryName: 'C' });
    await tick();
    await tick();
    expect(router.url).toBe('/home');
  });

  it('una pagina ripristinata dalla cache del browser viene ricaricata', () => {
    const target = new EventTarget();
    let reloads = 0;
    reloadOnRestore(target, () => reloads++);
    target.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
    target.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    expect(reloads).toBe(1);
  });

  it('ID espositore: accetta solo interi positivi', () => {
    expect(parseExhibitorId(' 12 ')).toBe(12);
    for (const bad of ['', '0', '-3', '1.5', '12abc', '1e3', '99999999999']) {
      expect(parseExhibitorId(bad)).toBeNull();
    }
  });

  describe('inattività', () => {
    let watcher: InactivityWatcher;

    beforeEach(() => {
      vi.useFakeTimers();
      session.start('t', exhibitorUser(7));
      watcher = TestBed.inject(InactivityWatcher);
      watcher.start();
    });

    afterEach(() => {
      watcher.stop();
      vi.useRealTimers();
    });

    it('dopo 15 minuti senza attività esegue il logout', () => {
      vi.advanceTimersByTime(IDLE_LIMIT_MS + 5_000);
      server.expectOne('/api/v1/auth/logout');
      server.expectNone('/api/v1/me');
    });

    it('segnale periodico solo dopo attività, al massimo una volta al minuto', () => {
      vi.advanceTimersByTime(3 * 60_000);
      server.expectNone('/api/v1/me');
      document.dispatchEvent(new Event('keydown'));
      vi.advanceTimersByTime(5_000);
      server.expectOne('/api/v1/me').flush({});
      document.dispatchEvent(new Event('keydown'));
      vi.advanceTimersByTime(30_000);
      server.expectNone('/api/v1/me');
      vi.advanceTimersByTime(35_000);
      server.expectOne('/api/v1/me').flush({});
    });

    it('dopo la sospensione del computer il mouse non riattiva la sessione', () => {
      vi.setSystemTime(Date.now() + IDLE_LIMIT_MS + 1_000); // il tempo passa senza timer
      document.dispatchEvent(new Event('mousemove'));
      expect(session.status()).toBe('logout-pending');
      server.expectOne('/api/v1/auth/logout');
    });
  });
});
