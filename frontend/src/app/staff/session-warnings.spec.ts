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
