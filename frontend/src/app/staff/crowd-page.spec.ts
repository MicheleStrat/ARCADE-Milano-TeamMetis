import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AlertBand } from './alert-band';
import { CrowdPage } from './crowd-page';
import { fakeSource } from './fake-source';
import { OPS_SOURCE } from './ops-source';

const ALL_CLEAR = 'Nessun padiglione al 90% o oltre';

/** La schermata come la vede l'utente: la fascia degli avvisi sta nella cornice, sopra la pagina. */
@Component({ imports: [AlertBand, CrowdPage], template: '<app-alert-band /><app-crowd-page />' })
class Screen {}

describe('pagina Affollamento', () => {
  async function render() {
    const fake = fakeSource();
    TestBed.configureTestingModule({ providers: [{ provide: OPS_SOURCE, useValue: fake.source }] });
    const fixture = TestBed.createComponent(Screen);
    const element = fixture.nativeElement as HTMLElement;
    const show = async (step: number, changes = {}) => {
      fake.set(step, changes);
      await fixture.whenStable();
      return element.textContent!.replace(/\s+/g, ' ');
    };
    const type = async (selector: string, value: string) => {
      const input = element.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('change'));
      await fixture.whenStable();
      return element.textContent!.replace(/\s+/g, ' ');
    };
    return { element, show, type, fixture };
  }

  it('senza dati: trattini, spiegazione e nessuna rassicurazione', async () => {
    const { show } = await render();
    const text = await show(0);
    // "In attesa dei dati" lo scrive la barra di stato della cornice; la pagina non deve rassicurare.
    expect(text).toContain('La situazione attuale non è nota');
    expect(text).toContain('Dato non disponibile');
    expect(text).toContain('—');
    expect(text).not.toContain(ALL_CLEAR);
  });

  it('dati aggiornati senza avvisi: lo dice con l’ora della stima', async () => {
    const { show } = await render();
    expect(await show(5)).toContain(`${ALL_CLEAR} (stima delle 10:15)`);
  });

  it('allarme con icona e scritta, percentuale oltre 100', async () => {
    const { show, element } = await render();
    const text = await show(14);
    expect(text).toContain('105%');
    expect(text).toContain('950 presenze stimate su 900');
    expect(text).toContain('ALLARME');
    expect(element.querySelectorAll('.pavilion.over').length).toBe(1);
    expect(element.querySelector('.alerts')!.textContent).toContain('Padiglione 2');
    expect(text).not.toContain(ALL_CLEAR);
  });

  it('i padiglioni non sono sommati e la stima è dichiarata', async () => {
    const { show } = await render();
    const text = await show(14);
    expect(text).toContain('Presenze stimate');
    expect(text).toContain('non si sommano');
    expect(text).not.toMatch(/totale/i);
  });

  it('fuori da "Aggiornato" non dice mai che va tutto bene, ma tiene gli avvisi con l’ora', async () => {
    const { show } = await render();
    for (const changes of [{ paused: true }, { missed: 3 }, { finished: true }]) {
      expect(await show(5, changes)).not.toContain(ALL_CLEAR);
      const over = await show(14, changes);
      expect(over).toContain('ALLARME');
      expect(over).toContain('dati delle 12:30');
    }
  });

  it('capienza abbassata a dati fermi: l’avviso compare, senza presentarlo come attuale', async () => {
    const { show, type } = await render();
    await show(5, { missed: 3 });
    const text = await type('#capacity-P1', '100');
    expect(text).toContain('ALLARME');
    expect(text).toContain('dati delle 10:15');
    expect(text).not.toContain(ALL_CLEAR);
  });

  it('capienza non valida: messaggio e valore precedente', async () => {
    const { show, type, element } = await render();
    await show(14);
    const text = await type('#capacity-P2', '12.5');
    expect(text).toContain('numero intero da 1 a 100000');
    expect(element.querySelector<HTMLInputElement>('#capacity-P2')!.value).toBe('900');
    expect(text).toContain('Capienze di prova, valide solo su questa schermata');
  });

  it('cambiando la permanenza le stime si ricalcolano', async () => {
    const { show, element, fixture } = await render();
    await show(14);
    const select = element.querySelector<HTMLSelectElement>('#dwell')!;
    select.value = '15';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(element.textContent!.replace(/\s+/g, ' ')).toContain('150 presenze stimate su 900');
  });
});
