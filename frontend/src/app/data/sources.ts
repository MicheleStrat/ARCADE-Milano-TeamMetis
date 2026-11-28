import { InjectionToken } from '@angular/core';
import { Observable, delay, of } from 'rxjs';
import { DEMO_CONTRACTS, DEMO_KPI, DEMO_VISITS } from './demo-data';
import { PortalContract, PortalKpi, PortalVisit } from './models';

/** Quando un endpoint è pronto si sostituisce solo la sua sorgente, con demo = false. */
export interface DataSource<T> {
  readonly demo: boolean;
  load(): Observable<T[]>;
}

function demoSource<T>(rows: T[]): DataSource<T> {
  return { demo: true, load: () => of(structuredClone(rows)).pipe(delay(200)) };
}

export const CONTRACTS = new InjectionToken<DataSource<PortalContract>>('contratti', {
  providedIn: 'root', factory: () => demoSource(DEMO_CONTRACTS),
});
export const VISITS = new InjectionToken<DataSource<PortalVisit>>('visite', {
  providedIn: 'root', factory: () => demoSource(DEMO_VISITS),
});
export const KPI = new InjectionToken<DataSource<PortalKpi>>('risultati', {
  providedIn: 'root', factory: () => demoSource(DEMO_KPI),
});
