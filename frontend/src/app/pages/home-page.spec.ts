import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { SessionStore, exhibitorUser } from '../auth/session.store';
import { DEMO_CONTRACTS, DEMO_KPI } from '../data/demo-data';
import { PortalContract, PortalKpi } from '../data/models';
import { CONTRACTS, DataSource, KPI } from '../data/sources';
import { HomePage } from './home-page';

const source = <T>(rows: T[], demo = true): DataSource<T> => ({ demo, load: () => of(rows) });
const broken = { demo: true, load: () => throwError(() => new Error('rete')) };

// Date lontane: "scaduto" e "da pagare" non dipendono dal giorno in cui girano i test.
const contract = (changes: Partial<PortalContract>): PortalContract => ({
  contractId: 1, contractNumber: 'C-1', editionYear: 2026, status: 'SIGNED', signedOn: '2000-01-10',
  listAmount: 100, discountPct: 0, netAmount: 100, stands: 'S-1',
  depositDueOn: null, depositPaidOn: null, balanceDueOn: null, balancePaidOn: null,
  ...changes,
});
const paid = { depositPaidOn: '2000-01-01', balancePaidOn: '2000-01-02' };

async function render(
  data: { contracts?: DataSource<PortalContract>; kpi?: DataSource<PortalKpi> } = {},
) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CONTRACTS, useValue: data.contracts ?? source(DEMO_CONTRACTS) },
      { provide: KPI, useValue: data.kpi ?? source(DEMO_KPI) },
    ],
  });
  const session = TestBed.inject(SessionStore);
  session.start('t', exhibitorUser(7));
  session.profile.set({ exhibitorId: 7, exhibitorCode: 'ESP7', legalName: 'Nome Vero', categoryName: 'Categoria' });
  const fixture = TestBed.createComponent(HomePage);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const clean = (value: string | null) => value!.replace(/\s+/g, ' ').trim();
  return {
    fixture,
    element,
    text: () => clean(element.textContent),
    pending: () => [...element.querySelectorAll('.todo li')].map((li) => clean(li.textContent)),
    part: (name: string) => clean(element.querySelector(`[data-part="${name}"]`)?.textContent ?? ''),
  };
}

describe('Home espositore', () => {
  it('Da fare: solo le rate non pagate, prima le scadute, poi per data; la scadenza mancante in fondo', async () => {
    const { element, pending } = await render({
      contracts: source([
        contract({ contractId: 1, contractNumber: 'C-FUTURO', depositDueOn: '2999-06-01', balanceDueOn: null }),
        contract({ contractId: 2, contractNumber: 'C-MISTO', editionYear: 2025,
          depositDueOn: '1999-01-01', depositPaidOn: '1999-01-01', balanceDueOn: '2000-03-01' }),
        contract({ contractId: 3, contractNumber: 'C-ANNULLATO', status: 'CANCELLED', depositDueOn: '2000-01-01' }),
      ]),
    });
    expect(pending()).toEqual([
      expect.stringMatching(/Saldo 2025.*C-MISTO.*Scaduto il 01\/03\/2000/),
      expect.stringMatching(/Acconto 2026.*C-FUTURO.*Da pagare entro il 01\/06\/2999/),
      expect.stringMatching(/Saldo 2026.*C-FUTURO.*scadenza non disponibile/),
    ]);
    expect(element.querySelectorAll('.todo li.overdue').length).toBe(1);
    expect(element.querySelector('a[href="/contratto"]')).not.toBeNull();
  });

  it('senza rate da pagare lo dice', async () => {
    const { text, pending } = await render({ contracts: source([contract(paid)]) });
    expect(pending()).toEqual([]);
    expect(text()).toContain('Nessun pagamento in sospeso');
  });

  it('senza contratti non dichiara che è tutto pagato', async () => {
    const { text, part } = await render({ contracts: source<PortalContract>([]) });
    expect(part('da-fare')).toContain('Nessun dato disponibile');
    expect(text()).not.toContain('Nessun pagamento in sospeso');
  });

  it('contratti non caricati: errore con Riprova, e l’ultima edizione resta', async () => {
    const { text, part } = await render({ contracts: broken });
    expect(part('da-fare')).toContain('Riprova');
    expect(text()).not.toContain('Nessun pagamento in sospeso');
    expect(text()).not.toContain('Il tuo stand');
    expect(part('ultima-edizione')).toContain('301');
  });

  it('risultati non caricati: i pagamenti e lo stand restano', async () => {
    const { part, pending } = await render({ kpi: broken });
    expect(part('ultima-edizione')).toContain('Riprova');
    expect(pending().length).toBeGreaterThan(0);
    expect(part('stand')).toContain('DEMO-01');
  });

  it('il tuo stand: contratto non annullato dell’edizione più recente; la bozza è segnalata', async () => {
    const { part } = await render({
      contracts: source([
        contract({ contractId: 1, editionYear: 2025, stands: 'S-VECCHIO' }),
        contract({ contractId: 2, editionYear: 2027, status: 'CANCELLED', stands: 'S-ANNULLATO' }),
        contract({ contractId: 3, editionYear: 2026, status: 'DRAFT', signedOn: null, stands: 'S-BOZZA' }),
      ]),
    });
    expect(part('stand')).toContain('Il tuo stand (2026)');
    expect(part('stand')).toContain('S-BOZZA');
    expect(part('stand')).toContain('Bozza');
    expect(part('stand')).toContain('non ancora firmato');
    expect(part('stand')).not.toContain('S-VECCHIO');
    expect(part('stand')).not.toContain('S-ANNULLATO');
  });

  it('il tuo stand: due contratti nella stessa edizione si vedono entrambi; lo stand mancante è dichiarato', async () => {
    const { part } = await render({
      contracts: source([
        contract({ contractId: 1, stands: 'S-UNO' }),
        contract({ contractId: 2, stands: null }),
      ]),
    });
    expect(part('stand')).toContain('S-UNO');
    expect(part('stand')).toContain('nessuno stand indicato');
    expect(part('stand')).toContain('Firmato il 10/01/2000');
  });

  it('solo contratti annullati: nessuno stand attivo', async () => {
    const { part } = await render({ contracts: source([contract({ status: 'CANCELLED' })]) });
    expect(part('stand')).toContain('Nessun contratto attivo');
  });

  it('ultima edizione: visite, variazione sulla precedente e link al riepilogo', async () => {
    const { element, part } = await render();
    expect(part('ultima-edizione')).toContain('Ultima edizione (2025)');
    expect(part('ultima-edizione')).toContain('301');
    expect(part('ultima-edizione')).toContain('+201% di visite rispetto al 2024');
    expect(element.querySelector('a[href="/riepilogo"]')).not.toBeNull();
  });

  it('ultima edizione: nessuna variazione inventata e visite mancanti come trattino', async () => {
    const first = await render({ kpi: source([DEMO_KPI[0]]) });
    expect(first.part('ultima-edizione')).toContain('Nessuna edizione precedente');
    expect(first.part('ultima-edizione')).not.toContain('%');
    const missing = await render({ kpi: source([{ ...DEMO_KPI[1], visits: null, visitsDeltaPct: null }]) });
    expect(missing.part('ultima-edizione')).toContain('—');
    expect(missing.part('ultima-edizione')).toContain('Dato non disponibile');
    expect(missing.part('ultima-edizione')).toContain('Variazione non disponibile');
  });

  it('ultima edizione: salta quella che non ha ancora visite', async () => {
    const future = { ...DEMO_KPI[1], editionYear: 2026, visits: null, visitsDeltaPct: null, prevYear: 2025 };
    const { part } = await render({ kpi: source([...DEMO_KPI, future]) });
    expect(part('ultima-edizione')).toContain('Ultima edizione (2025)');
    expect(part('ultima-edizione')).toContain('301');
  });

  it('l’etichetta demo segue ogni sorgente', async () => {
    const mixed = await render({ contracts: source(DEMO_CONTRACTS, false) });
    expect(mixed.part('da-fare')).not.toContain('dati demo');
    expect(mixed.part('stand')).not.toContain('dati demo');
    expect(mixed.part('ultima-edizione')).toContain('dati demo');
    const real = await render({ contracts: source(DEMO_CONTRACTS, false), kpi: source(DEMO_KPI, false) });
    expect(real.text()).not.toContain('dati demo');
    expect(real.text()).not.toContain('inventate');
    expect(real.text()).toContain('Nome Vero');
  });
});
