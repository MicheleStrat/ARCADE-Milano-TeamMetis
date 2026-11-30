import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from './auth.interceptor';
import { IDLE_LIMIT_MS, InactivityWatcher } from './inactivity';
import { SessionStore, exhibitorUser } from './session.store';
import { CHANNEL_FACTORY, ChannelLike } from './tab-sync';

const MINUTE = 60_000;

describe('inattività con più schede', () => {
  let session: SessionStore;
  let server: HttpTestingController;
  let watcher: InactivityWatcher;
  let channel: ChannelLike;
  let sent: unknown[];

  const otherTab = (id: number) => channel.onmessage!({ data: { type: 'activity', user: `espositore-${id}` } });
  const logoutRequests = () => server.match('/api/v1/auth/logout').length;
  // Conta i segnali inviati; quelli già annullati da un logout non si possono completare.
  const answerPings = () => {
    const pings = server.match('/api/v1/me');
    pings.filter((ping) => !ping.cancelled).forEach((ping) => ping.flush({}));
    return pings.length;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    sent = [];
    channel = { onmessage: null, postMessage: (m) => sent.push(m), close: () => {} };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: CHANNEL_FACTORY, useValue: () => channel },
      ],
    });
    session = TestBed.inject(SessionStore);
    server = TestBed.inject(HttpTestingController);
    session.start('token-segreto', exhibitorUser(7));
    watcher = TestBed.inject(InactivityWatcher);
    watcher.start();
  });

  afterEach(() => {
    watcher.stop();
    vi.useRealTimers();
  });

  it('una scheda ferma non esegue il logout mentre lo stesso espositore lavora in un’altra', () => {
    let pings = 0;
    for (let minute = 0; minute < 40; minute += 5) {
      vi.advanceTimersByTime(5 * MINUTE);
      otherTab(7);
      vi.advanceTimersByTime(5_000);
      pings += answerPings();
    }
    expect(logoutRequests()).toBe(0);
    expect(session.status()).toBe('authenticated');
    // Anche la sessione di questa scheda resta attiva sul server.
    expect(pings).toBeGreaterThan(0);
  });

  it('quando l’utente è fermo in tutte le schede il logout avviene', () => {
    vi.advanceTimersByTime(10 * MINUTE);
    otherTab(7);
    vi.advanceTimersByTime(IDLE_LIMIT_MS + 5_000);
    answerPings();
    expect(logoutRequests()).toBe(1);
  });

  it('l’attività di un altro espositore non conta', () => {
    vi.advanceTimersByTime(10 * MINUTE);
    otherTab(8);
    vi.advanceTimersByTime(5 * MINUTE + 5_000);
    expect(logoutRequests()).toBe(1);
  });

  it('un avviso arrivato dopo la scadenza non riattiva la sessione', () => {
    vi.setSystemTime(Date.now() + IDLE_LIMIT_MS + 1_000);
    otherTab(7);
    vi.advanceTimersByTime(5_000);
    expect(logoutRequests()).toBe(1);
    expect(answerPings()).toBe(0);
  });

  it('avvisa le altre schede al massimo ogni 5 secondi, senza token', () => {
    document.dispatchEvent(new Event('keydown'));
    document.dispatchEvent(new Event('mousemove'));
    expect(sent).toEqual([{ type: 'activity', user: 'espositore-7' }]);
    vi.advanceTimersByTime(6_000);
    document.dispatchEvent(new Event('keydown'));
    expect(sent.length).toBe(2);
    expect(JSON.stringify(sent)).not.toContain('token-segreto');
  });
});
