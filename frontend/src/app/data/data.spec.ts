import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, throwError } from 'rxjs';
import { SessionStore, exhibitorUser } from '../auth/session.store';
import { byDayHour, byStand, totalVisits, yearsDesc } from './aggregate';
import { loadRows } from './load-rows';
import { PortalVisit } from './models';
import { CONTRACTS, DataSource, KPI, VISITS } from './sources';

const visit = (standCode: string, visitDate: string, visitHour: number, visits: number): PortalVisit =>
  ({ editionYear: Number(visitDate.slice(0, 4)), standCode, visitDate, visitHour, visits });

describe('dati', () => {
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

  it('aggrega le visite per anno, ora e stand', () => {
    const rows = [visit('B', '2025-12-20', 10, 2), visit('A', '2025-12-19', 11, 5),
      visit('B', '2025-12-19', 11, 1), visit('A', '2024-12-19', 9, 4)];
    expect(yearsDesc(rows)).toEqual([2025, 2024]);
    expect(totalVisits(rows)).toBe(12);
    expect(byDayHour(rows.filter((r) => r.editionYear === 2025))).toEqual([
      { date: '2025-12-19', hour: 11, visits: 6 },
      { date: '2025-12-20', hour: 10, visits: 2 },
    ]);
    expect(byStand(rows)).toEqual([{ standCode: 'A', visits: 9 }, { standCode: 'B', visits: 3 }]);
  });

  describe('caricamento', () => {
    let session: SessionStore;
    const run = <T>(source: DataSource<T>) =>
      runInInjectionContext(TestBed.inject(Injector), () => loadRows(source));

    beforeEach(() => {
      session = TestBed.inject(SessionStore);
      session.start('t', exhibitorUser(7));
    });

    it('una risposta arrivata dopo il logout viene scartata', () => {
      const answer = new Subject<number[]>();
      const result = run({ demo: true, load: () => answer });
      session.lock();
      answer.next([1, 2, 3]);
      expect(result.state().kind).not.toBe('ready');
    });

    it('un errore porta allo stato errore e Riprova ricarica', () => {
      let calls = 0;
      const answer = new Subject<number[]>();
      const result = run({ demo: false, load: () => (calls++ === 0 ? throwError(() => new Error('rete')) : answer) });
      expect(result.state().kind).toBe('error');
      result.reload();
      answer.next([]);
      expect(result.state()).toEqual({ kind: 'ready', rows: [] });
      expect(session.status()).toBe('authenticated');
    });
  });
});
