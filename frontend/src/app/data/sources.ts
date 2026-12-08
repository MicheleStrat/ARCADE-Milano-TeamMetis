import { HttpClient } from '@angular/common/http';
import { InjectionToken, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '../auth/auth.interceptor';
import { PortalContract, PortalKpi, PortalVisit } from './models';

/** demo = true fa comparire l'etichetta "dati demo" sulle pagine. */
export interface DataSource<T> {
  readonly demo: boolean;
  load(): Observable<T[]>;
}

/** Da chiamare dentro una factory: usa il contesto di injection. */
function apiSource<T>(path: string): DataSource<T> {
  const http = inject(HttpClient);
  return { demo: false, load: () => http.get<T[]>(`${API}/portal/me/${path}`) };
}

export const CONTRACTS = new InjectionToken<DataSource<PortalContract>>('contratti', {
  providedIn: 'root', factory: () => apiSource<PortalContract>('contracts'),
});
export const VISITS = new InjectionToken<DataSource<PortalVisit>>('visite', {
  providedIn: 'root', factory: () => apiSource<PortalVisit>('visits'),
});
export const KPI = new InjectionToken<DataSource<PortalKpi>>('risultati', {
  providedIn: 'root', factory: () => apiSource<PortalKpi>('kpi'),
});
