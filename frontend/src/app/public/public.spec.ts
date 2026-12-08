import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { authInterceptor } from '../auth/auth.interceptor';
import { SessionStore, exhibitorUser } from '../auth/session.store';
import { StandFilters, filterStands } from './catalog-filter';
import { CatalogPage } from './catalog-page';
import { LandingPage } from './landing-page';
import { Catalog } from './public-api';

const catalog: Catalog = {
  editionYear: 2026,
  pavilions: [{ code: 'P1', name: 'Console & PC', pricePerSqm: 190 }, { code: 'P3', name: 'Indie', pricePerSqm: null }],
  categories: [{ categoryId: 4, name: 'Publisher' }],
  stands: [
    { standCode: 'P1-A01', pavilionCode: 'P1', sqm: 18, positionType: 'LINEA', indicativePrice: 3420 },
    { standCode: 'P1-A02', pavilionCode: 'P1', sqm: 144, positionType: 'ISOLA', indicativePrice: 34200 },
    { standCode: 'P3-B01', pavilionCode: 'P3', sqm: 4, positionType: 'ANGOLO', indicativePrice: null },
  ],
};

const none: StandFilters = { pavilion: '', position: '', minSqm: null, maxSqm: null };

function setup() {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
  });
  return TestBed.inject(HttpTestingController);
}

async function render(page: Type<unknown>) {
  const server = setup();
  const fixture = TestBed.createComponent(page);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const text = () => element.textContent!.replace(/\s+/g, ' ');
  return { server, fixture, element, text };
}

describe('sito pubblico', () => {
  it('filtra per padiglione, posizione e metri quadrati', () => {
    const codes = (f: Partial<typeof none>) => filterStands(catalog.stands, { ...none, ...f }).map((s) => s.standCode);
    expect(codes({})).toEqual(['P1-A01', 'P1-A02', 'P3-B01']);
    expect(codes({ pavilion: 'P1' })).toEqual(['P1-A01', 'P1-A02']);
    expect(codes({ position: 'ISOLA' })).toEqual(['P1-A02']);
    expect(codes({ minSqm: 18, maxSqm: 18 })).toEqual(['P1-A01']);
  });

  it('le richieste pubbliche partono senza sessione e senza token, anche per chi è entrato', () => {
    const server = setup();
    const http = TestBed.inject(HttpClient);
    http.get('/api/v1/public/stands').subscribe();
    expect(server.expectOne('/api/v1/public/stands').request.headers.has('Authorization')).toBe(false);
    TestBed.inject(SessionStore).start('t', exhibitorUser(7));
    http.get('/api/v1/public/stands').subscribe();
    expect(server.expectOne('/api/v1/public/stands').request.headers.has('Authorization')).toBe(false);
  });

  it('presentazione: padiglioni con il prezzo, "su richiesta" se manca', async () => {
    const { server, fixture, text, element } = await render(LandingPage);
    server.expectOne('/api/v1/public/stands').flush(catalog);
    await fixture.whenStable();
    expect(text()).toContain('2026');
    expect(text()).toContain('Console & PC');
    expect(text()).toContain('su richiesta');
    expect(text()).not.toMatch(/(^|\D)0,00/); // nessun prezzo a zero ("190,00" va bene)
    expect(element.querySelector('a[href="/espositori/stand"]')).not.toBeNull();
  });

  it('catalogo: righe, collegamento alla richiesta e filtro', async () => {
    const { server, fixture, text, element } = await render(CatalogPage);
    server.expectOne('/api/v1/public/stands').flush(catalog);
    await fixture.whenStable();
    expect(element.querySelectorAll('tbody tr').length).toBe(3);
    expect(element.querySelector('a[href="/espositori/richiesta/P1-A01"]')).not.toBeNull();
    expect(text()).toContain('su richiesta');
    const select = element.querySelector<HTMLSelectElement>('select[name="pavilion"]')!;
    select.value = 'P3';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(element.querySelectorAll('tbody tr').length).toBe(1);
  });

  it('catalogo: la posizione sta anche sotto il codice, per gli schermi stretti', async () => {
    const { server, fixture, element } = await render(CatalogPage);
    server.expectOne('/api/v1/public/stands').flush(catalog);
    await fixture.whenStable();
    expect(element.querySelector('tbody th .under')?.textContent?.trim()).toBe('In linea');
  });

  it('catalogo senza stand in vendita: non dà la colpa ai filtri', async () => {
    const { server, fixture, text } = await render(CatalogPage);
    server.expectOne('/api/v1/public/stands').flush({ ...catalog, stands: [] });
    await fixture.whenStable();
    expect(text()).toContain('Al momento non ci sono stand in vendita');
    expect(text()).not.toContain('con questi filtri');
  });

  it('catalogo: filtri senza risultati', async () => {
    const { server, fixture, text, element } = await render(CatalogPage);
    server.expectOne('/api/v1/public/stands').flush(catalog);
    await fixture.whenStable();
    const min = element.querySelector<HTMLInputElement>('input[name="minSqm"]')!;
    min.value = '999';
    min.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(text()).toContain('Nessuno stand con questi filtri');
  });

  it('catalogo non raggiungibile: errore con Riprova', async () => {
    const { server, fixture, text, element } = await render(CatalogPage);
    server.expectOne('/api/v1/public/stands').flush(null, { status: 503, statusText: 'Down' });
    await fixture.whenStable();
    expect(text()).toContain('Riprova');
    element.querySelector('button')!.click();
    server.expectOne('/api/v1/public/stands').flush(catalog);
    await fixture.whenStable();
    expect(element.querySelectorAll('tbody tr').length).toBe(3);
  });
});
