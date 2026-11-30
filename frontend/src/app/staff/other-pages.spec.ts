import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EntriesPage } from './entries-page';
import { fakeSource } from './fake-source';
import { OPS_SOURCE } from './ops-source';
import { StandsPage } from './stands-page';

describe('Ingressi e Stand', () => {
  async function render(page: Type<unknown>, step: number) {
    const fake = fakeSource();
    fake.set(step);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: OPS_SOURCE, useValue: fake.source }] });
    const fixture = TestBed.createComponent(page);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    return { element, text: element.textContent!.replace(/\s+/g, ' ') };
  }

  it('ingressi in fiera, per padiglione e picco con l’ora', async () => {
    const { text, element } = await render(EntriesPage, 34);
    expect(text).toMatch(/Ingressi in fiera fino alle 17:30\s*4\.?695/);
    expect(text).toContain('persone contate una volta al giorno');
    expect(text).toContain('Picco stimato: 950 alle 12:30');
    expect(text).not.toMatch(/totale/i);
    expect(element.querySelectorAll('svg polyline').length).toBe(3);
    expect(element.querySelectorAll('tbody tr').length).toBe(34);
  });

  it('il grafico ha orari e scala leggibili', async () => {
    const { element } = await render(EntriesPage, 14);
    const axis = [...element.querySelectorAll('.chart-axis span')].map((s) => s.textContent!.trim());
    expect(axis).toEqual(['09:15', '13:15', '17:30']);
    expect(element.querySelector('.chart-scale')!.textContent).toContain('linea in alto = 950 presenze stimate');
    expect(element.querySelectorAll('svg.chart line.grid').length).toBe(2);
  });

  it('ingressi senza dati: trattini e spiegazione, nessun grafico', async () => {
    const { text, element } = await render(EntriesPage, 0);
    expect(text).toContain('—');
    expect(text).toContain('Dato non disponibile');
    expect(element.querySelector('svg')).toBeNull();
  });

  it('stand in ordine di visite, visite per ora e nota', async () => {
    const { text, element } = await render(StandsPage, 5);
    const rows = [...element.querySelectorAll('.ranking tbody tr')].map((r) => r.querySelector('th')!.textContent!.trim());
    expect(rows[0]).toBe('DEMO-01');
    expect(rows.length).toBe(6);
    expect(text).toContain('Una visita non è un contatto');
    expect(element.querySelectorAll('.bars li').length).toBe(2);
  });

  it('stand senza dati', async () => {
    expect((await render(StandsPage, 0)).text).toContain('Nessun dato disponibile');
  });
});
