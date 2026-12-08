import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { API } from '../auth/auth.interceptor';

export type PositionType = 'LINEA' | 'ANGOLO' | 'PENISOLA' | 'ISOLA';

export interface CatalogPavilion { code: string; name: string; pricePerSqm: number | null; }
export interface Category { categoryId: number; name: string; }
export interface CatalogStand {
  standCode: string;
  pavilionCode: string;
  sqm: number;
  positionType: PositionType;
  indicativePrice: number | null;
}
export interface Catalog {
  editionYear: number | null;
  pavilions: CatalogPavilion[];
  categories: Category[];
  stands: CatalogStand[];
}
export interface StandRequest {
  standCode: string;
  companyName: string;
  vatNumber: string;
  categoryId: number | null;
  city: string;
  contactName: string;
  email: string;
  privacyAccepted: boolean;
}

@Injectable({ providedIn: 'root' })
export class PublicApi {
  private readonly http = inject(HttpClient);

  catalog() {
    return this.http.get<Catalog>(`${API}/public/stands`);
  }

  send(request: StandRequest) {
    return this.http.post<{ requestNumber: string }>(`${API}/public/stand-requests`, request);
  }
}

export type CatalogState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; catalog: Catalog };

/** Come loadRows, ma senza sessione. Da chiamare nel contesto di injection di un componente. */
export function loadCatalog() {
  const api = inject(PublicApi);
  const destroyRef = inject(DestroyRef);
  const state = signal<CatalogState>({ kind: 'loading' });
  const reload = () => {
    state.set({ kind: 'loading' });
    api.catalog().pipe(takeUntilDestroyed(destroyRef)).subscribe({
      next: (catalog) => state.set({ kind: 'ready', catalog }),
      error: () => state.set({ kind: 'error' }),
    });
  };
  reload();
  return { state: state.asReadonly(), reload };
}
