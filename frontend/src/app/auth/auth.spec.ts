import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { SessionStore } from './session.store';
import { CHANNEL_FACTORY, ChannelLike } from './tab-sync';

const PROFILE = { exhibitorId: 7, exhibitorCode: 'DEMO7', legalName: 'Demo Srl', categoryName: 'Demo' };

describe('accesso e logout', () => {
  let auth: AuthService;
  let session: SessionStore;
  let http: HttpClient;
  let server: HttpTestingController;
  let sent: unknown[];
  let channel: ChannelLike;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    sent = [];
    channel = { onmessage: null, postMessage: (m) => sent.push(m), close: () => {} };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: CHANNEL_FACTORY, useValue: () => channel },
      ],
    });
    auth = TestBed.inject(AuthService);
    session = TestBed.inject(SessionStore);
    http = TestBed.inject(HttpClient);
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => server.verify());

  const tick = () => new Promise((resolve) => setTimeout(resolve));

  async function enter(token = 'token-segreto') {
    const done = auth.login(7);
    server.expectOne('/api/v1/dev/token').flush({ accessToken: token });
    await tick();
    const profile = server.expectOne('/api/v1/portal/me');
    expect(profile.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    profile.flush(PROFILE);
    expect(await done).toBe(true);
  }

  it('il token non finisce negli archivi del browser', async () => {
    await enter();
    const stored = JSON.stringify([{ ...localStorage }, { ...sessionStorage }]) + document.cookie;
    expect(stored).not.toContain('token-segreto');
  });

  it('con 204 cancella token e dati e avvisa le altre schede', async () => {
    await enter();
    const done = auth.logout();
    expect(session.status()).toBe('logout-pending');
    expect(session.profile()).toBeNull();
    server.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await done;
    expect(session.status()).toBe('anonymous');
    expect(session.token).toBeNull();
    expect(session.notice()).toBe('logged-out');
    expect(sent).toEqual([{ type: 'logout', user: 'espositore-7' }]);
  });

  it('se il server non risponde resta "non confermato" e Riprova funziona', async () => {
    await enter();
    const first = auth.logout();
    server.expectOne('/api/v1/auth/logout').error(new ProgressEvent('error'));
    await first;
    expect(session.status()).toBe('logout-pending');
    expect(session.notice()).not.toBe('logged-out');
    expect(sent).toEqual([]);

    const second = auth.retryLogout();
    const retry = server.expectOne('/api/v1/auth/logout');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer token-segreto');
    retry.flush(null, { status: 204, statusText: 'No Content' });
    await second;
    expect(session.status()).toBe('anonymous');
  });

  it('con 401 dice "sessione terminata" e non dichiara chiuse le altre schede', async () => {
    await enter();
    const done = auth.logout();
    server.expectOne('/api/v1/auth/logout').flush(null, { status: 401, statusText: 'Unauthorized' });
    await done;
    expect(session.notice()).toBe('ended');
    expect(session.token).toBeNull();
    expect(sent).toEqual([]);
  });

  it('doppio clic: una sola richiesta di logout', async () => {
    await enter();
    const done = auth.logout();
    void auth.logout();
    void auth.retryLogout();
    server.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await done;
  });

  it('una risposta in ritardo dopo il logout non arriva alla pagina', async () => {
    await enter();
    const received: unknown[] = [];
    http.get('/api/v1/editions').subscribe((v) => received.push(v));
    const slow = server.expectOne('/api/v1/editions');
    const done = auth.logout();
    expect(slow.cancelled).toBe(true);
    expect(received).toEqual([]);
    server.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await done;
  });

  it('la risposta di un logout vecchio non chiude la sessione nuova', async () => {
    await enter('vecchio');
    const done = auth.logout();
    const old = server.expectOne('/api/v1/auth/logout');
    session.clear('ended'); // per esempio un avviso da un'altra scheda
    await enter('nuovo');
    old.flush(null, { status: 204, statusText: 'No Content' });
    await done;
    expect(session.status()).toBe('authenticated');
    expect(session.token).toBe('nuovo');
  });

  it('un 401 su una richiesta qualunque cancella token e dati', async () => {
    await enter();
    http.get('/api/v1/me').subscribe({ error: () => {} });
    server.expectOne('/api/v1/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(session.status()).toBe('anonymous');
    expect(session.token).toBeNull();
    expect(session.profile()).toBeNull();
  });

  it('il token non viene inviato fuori dalle API del portale', async () => {
    await enter();
    http.get('https://esempio.test/api/v1/me').subscribe();
    const external = server.expectOne('https://esempio.test/api/v1/me');
    expect(external.request.headers.has('Authorization')).toBe(false);
    external.flush({});
  });

  it('profilo non trovato: esegue il logout e lo spiega', async () => {
    const done = auth.login(999);
    server.expectOne('/api/v1/dev/token').flush({ accessToken: 't' });
    await tick();
    server.expectOne('/api/v1/portal/me').flush(null, { status: 404, statusText: 'Not Found' });
    await tick();
    server.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    expect(await done).toBe(false);
    expect(session.notice()).toBe('not-found');
  });

  it("l'avviso di un'altra scheda chiude solo lo stesso espositore", async () => {
    await enter();
    channel.onmessage!({ data: { type: 'logout', user: 'espositore-8' } });
    expect(session.status()).toBe('authenticated');
    channel.onmessage!({ data: { type: 'logout', user: 'espositore-7' } });
    expect(session.status()).toBe('anonymous');
    expect(session.notice()).toBe('ended');
  });
});
