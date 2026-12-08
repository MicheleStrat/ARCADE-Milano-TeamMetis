import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { SessionStore, exhibitorUser } from '../auth/session.store';
import { PortalContract, PortalKpi, PortalVisit } from '../data/models';
import { CONTRACTS, DataSource, KPI, VISITS } from '../data/sources';
import { DEMO_CONTRACTS, DEMO_KPI, DEMO_VISITS } from '../data/demo-data';
import { ContractPage } from './contract-page';
import { SummaryPage } from './summary-page';
import { VisitsPage } from './visits-page';

const source = <T>(rows: T[], demo = true): DataSource<T> => ({ demo, load: () => of(rows) });

async function render(
  page: Type<unknown>,
  data: { kpi?: DataSource<PortalKpi>; visits?: DataSource<PortalVisit>; contracts?: DataSource<PortalContract> } = {},
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: KPI, useValue: data.kpi ?? source(DEMO_KPI) },
      { provide: VISITS, useValue: data.visits ?? source(DEMO_VISITS) },
      { provide: CONTRACTS, useValue: data.contracts ?? source(DEMO_CONTRACTS) },
    ],
  });
  const session = TestBed.inject(SessionStore);
  session.start('t', exhibitorUser(7));
  session.profile.set({ exhibitorId: 7, exhibitorCode: 'ESP7', legalName: 'Nome Vero', categoryName: 'Categoria' });
  const fixture = TestBed.createComponent(page);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, element, text: () => element.textContent!.replace(/\s+/g, ' ') };
}

describe('pagine', () => {
  it('Riepilogo: ultima edizione, valori mancanti e variazioni', async () => {
    const { element, text } = await render(SummaryPage);
    expect(text()).toContain('Nome Vero');
    expect(text()).toContain('Edizione 2025');
    expect(text()).toContain('301');
    expect(text()).toContain('+12,5%');
    expect(text()).toContain('Dato non disponibile');
    expect(element.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('Riepilogo con una sola edizione: nessuna variazione inventata', async () => {
    const { element, text } = await render(SummaryPage, { kpi: source([DEMO_KPI[0]]) });
    expect(element.querySelectorAll('tbody tr').length).toBe(1);
    expect(text()).toContain('nessuna edizione precedente');
    expect(text()).not.toContain('+');
  });

  it('Riepilogo: i riquadri saltano l’edizione senza visite, la tabella la mostra', async () => {
    const future = { ...DEMO_KPI[1], editionYear: 2026, visits: null, visitsDeltaPct: null, prevYear: 2025 };
    const { element, text } = await render(SummaryPage, { kpi: source([...DEMO_KPI, future]) });
    expect(text()).toContain('Edizione 2025');
    expect(element.querySelectorAll('tbody tr').length).toBe(3);
  });

  it('l’etichetta demo segue la sorgente', async () => {
    for (const page of [SummaryPage, VisitsPage, ContractPage]) {
      expect((await render(page)).text()).toContain('dati demo');
    }
    const real = await render(SummaryPage, { kpi: source(DEMO_KPI, false) });
    expect(real.text()).not.toContain('dati demo');
  });

  it('Visite: edizione più recente, totale e nota', async () => {
    const { fixture, element, text } = await render(VisitsPage);
    expect(text()).toMatch(/Totale visite\s*301/);
    expect(text()).toContain('Una visita non è un contatto');
    const select = element.querySelector('select')!;
    select.value = '2024';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(text()).toMatch(/Totale visite\s*100/);
  });

  it('Contratto: sconto, stati dei pagamenti e contratto annullato', async () => {
    const { text } = await render(ContractPage);
    expect(text()).toContain('5%');
    expect(text()).toContain('Scaduto il');
    expect(text()).toContain('Pagato il 15/09/2025');
    expect(text()).toContain('contratto annullato');
    expect(text()).toContain('IVA esclusa');
  });

  it('nessun dato ed errore hanno uno stato proprio', async () => {
    for (const page of [SummaryPage, VisitsPage, ContractPage]) {
      const empty = await render(page, { kpi: source([]), visits: source([]), contracts: source([]) });
      expect(empty.text()).toContain('Nessun dato disponibile');
      const broken = { demo: true, load: () => throwError(() => new Error('rete')) };
      const failed = await render(page, { kpi: broken, visits: broken, contracts: broken });
      expect(failed.text()).toContain('Riprova');
    }
  });
});
