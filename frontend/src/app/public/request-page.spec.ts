import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Catalog } from './public-api';
import { RequestPage } from './request-page';

const catalog: Catalog = {
  editionYear: 2026,
  pavilions: [{ code: 'P1', name: 'Console & PC', pricePerSqm: 190 }],
  categories: [{ categoryId: 4, name: 'Publisher' }],
  stands: [{ standCode: 'P1-A01', pavilionCode: 'P1', sqm: 18, positionType: 'LINEA', indicativePrice: 3420 }],
};

async function open(code: string) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ codice: code }) } } },
    ],
  });
  const server = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(RequestPage);
  server.expectOne('/api/v1/public/stands').flush(catalog);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const field = <T extends HTMLElement = HTMLInputElement>(name: string) =>
    element.querySelector<T & HTMLElement>(`[name="${name}"]`)!;
  const fill = () => {
    field('companyName').value = 'Prova Giochi Srl';
    field('vatNumber').value = 'IT00000000999';
    field<HTMLSelectElement>('categoryId').value = '4';
    field('city').value = 'Milano';
    field('contactName').value = 'Persona Inventata';
    field('email').value = 'referente@esempio.test';
    field('privacyAccepted').checked = true;
  };
  const submit = async () => {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };
  const text = () => element.textContent!.replace(/\s+/g, ' ');
  return { server, fixture, element, field, fill, submit, text };
}

const REQUESTS = '/api/v1/public/stand-requests';

describe('richiesta di uno stand', () => {
  it('stand inesistente: messaggio e ritorno all’elenco, niente modulo', async () => {
    const { element, text } = await open('P9-Z99');
    expect(text()).toContain('non è disponibile');
    expect(element.querySelector('form')).toBeNull();
    expect(element.querySelector('a[href="/espositori/stand"]')).not.toBeNull();
  });

  it('campi mancanti: errori sul posto e nessun invio', async () => {
    const { server, submit, element } = await open('P1-A01');
    await submit();
    expect(element.querySelectorAll('[aria-invalid="true"]').length).toBe(7);
    server.expectNone(REQUESTS);
  });

  it('correggendo un campo il suo errore si aggiorna subito, gli altri restano', async () => {
    const { fixture, submit, field } = await open('P1-A01');
    await submit();
    const type = async (name: string, value: string) => {
      field(name).value = value;
      field(name).dispatchEvent(new Event('input', { bubbles: true }));
      await fixture.whenStable();
    };
    await type('vatNumber', 'IT1');
    expect(field('vatNumber').getAttribute('aria-invalid')).toBe('true');
    await type('vatNumber', 'IT00000000999');
    expect(field('vatNumber').getAttribute('aria-invalid')).toBe('false');
    expect(field('city').getAttribute('aria-invalid')).toBe('true');
  });

  it('scrivendo in un campo senza errore non compaiono errori prima dell’invio', async () => {
    const { fixture, field, element } = await open('P1-A01');
    field('vatNumber').value = 'IT1';
    field('vatNumber').dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelectorAll('[aria-invalid="true"]').length).toBe(0);
  });

  it('invio valido: corpo corretto, un solo invio, numero di richiesta', async () => {
    const { server, fixture, fill, submit, text } = await open('P1-A01');
    fill();
    await submit();
    await submit();
    const call = server.expectOne(REQUESTS);
    expect(call.request.body).toEqual({
      standCode: 'P1-A01', companyName: 'Prova Giochi Srl', vatNumber: 'IT00000000999', categoryId: 4,
      city: 'Milano', contactName: 'Persona Inventata', email: 'referente@esempio.test', privacyAccepted: true,
    });
    call.flush({ requestNumber: 'RIC-00000001' }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(text()).toContain('RIC-00000001');
    expect(text()).toContain('non blocca lo stand');
  });

  it('stand venduto nel frattempo: messaggio chiaro e dati conservati', async () => {
    const { server, fixture, fill, submit, field, text } = await open('P1-A01');
    fill();
    await submit();
    server.expectOne(REQUESTS).flush({ code: 'STAND_NOT_SELLABLE' }, { status: 422, statusText: 'Unprocessable' });
    await fixture.whenStable();
    expect(text()).toContain('non è più disponibile');
    expect(field('companyName').value).toBe('Prova Giochi Srl');
  });

  it('errori del server sui campi e rete assente', async () => {
    const { server, fixture, fill, submit, field, text } = await open('P1-A01');
    fill();
    await submit();
    server.expectOne(REQUESTS).flush(
      { code: 'VALIDATION_ERROR', errors: [{ field: 'vatNumber', message: 'da 8 a 14 lettere o cifre' }] },
      { status: 422, statusText: 'Unprocessable' });
    await fixture.whenStable();
    expect(field('vatNumber').getAttribute('aria-invalid')).toBe('true');
    await submit();
    server.expectOne(REQUESTS).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(text()).toContain('Invio non riuscito');
    expect(field('city').value).toBe('Milano');
  });
});
