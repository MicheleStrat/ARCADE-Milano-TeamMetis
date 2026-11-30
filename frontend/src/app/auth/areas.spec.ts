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
