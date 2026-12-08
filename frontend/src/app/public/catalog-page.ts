import { Component, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { decimal, money } from '../format/format';
import { StateBox } from '../shared/ui';
import { POSITIONS, StandFilters, filterStands } from './catalog-filter';
import { loadCatalog } from './public-api';

@Component({
  selector: 'app-catalog-page',
  imports: [RouterLink, StateBox],
  template: `
    <h1>Stand disponibili</h1>
    <p class="hint">Prezzi indicativi, da confermare, IVA esclusa.</p>
    @if (data.state().kind !== 'ready') {
      <app-state-box [kind]="data.state().kind === 'error' ? 'error' : 'loading'" (retry)="data.reload()" />
    } @else {
      <section class="panel settings filters">
        <label>Padiglione
          <select name="pavilion" (change)="set('pavilion', $event)">
            <option value="">Tutti</option>
            @for (p of catalog()!.pavilions; track p.code) { <option [value]="p.code">{{ p.code }} · {{ p.name }}</option> }
          </select>
        </label>
        <label>Posizione
          <select name="position" (change)="set('position', $event)">
            <option value="">Tutte</option>
            @for (key of positionKeys; track key) { <option [value]="key">{{ positions[key] }}</option> }
          </select>
        </label>
        <label>Metri quadrati da
          <input name="minSqm" type="number" min="0" (input)="setSqm('minSqm', $event)" />
        </label>
        <label>a
          <input name="maxSqm" type="number" min="0" (input)="setSqm('maxSqm', $event)" />
        </label>
      </section>
      <p role="status">{{ visible().length }} stand</p>
      @if (visible().length) {
        <section class="panel">
          <!-- Sugli schermi stretti le colonne "wide" spariscono: il padiglione è già nel codice,
               la posizione passa sotto. -->
          <table class="comparison catalog">
            <thead>
              <tr>
                <th scope="col">Stand</th><th scope="col" class="wide">Padiglione</th><th scope="col">m²</th>
                <th scope="col" class="wide">Posizione</th><th scope="col">Prezzo indicativo</th>
                <th scope="col">Richiesta</th>
              </tr>
            </thead>
            <tbody>
              @for (s of visible(); track s.standCode) {
                <tr>
                  <th scope="row">{{ s.standCode }}<span class="under">{{ positions[s.positionType] }}</span></th>
                  <td class="wide">{{ s.pavilionCode }}</td>
                  <td>{{ decimal(s.sqm) }}</td>
                  <td class="wide">{{ positions[s.positionType] }}</td>
                  <td>{{ s.indicativePrice === null ? 'su richiesta' : money(s.indicativePrice) }}</td>
                  <td><a [routerLink]="['/espositori/richiesta', s.standCode]">Richiedi</a></td>
                </tr>
              }
            </tbody>
          </table>
        </section>
      } @else if (!catalog()!.stands.length) {
        <p>Al momento non ci sono stand in vendita.</p>
      } @else {
        <p>Nessuno stand con questi filtri.</p>
      }
    }
  `,
})
export class CatalogPage {
  readonly data = loadCatalog();
  readonly money = money;
  readonly decimal = decimal;
  readonly positions = POSITIONS;
  readonly positionKeys = Object.keys(POSITIONS) as (keyof typeof POSITIONS)[];
  private readonly filters = signal<StandFilters>({ pavilion: '', position: '', minSqm: null, maxSqm: null });

  readonly catalog = computed(() => {
    const state = this.data.state();
    return state.kind === 'ready' ? state.catalog : null;
  });
  readonly visible = computed(() => filterStands(this.catalog()?.stands ?? [], this.filters()));

  set(key: 'pavilion' | 'position', event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.filters.update((f) => ({ ...f, [key]: value }));
  }

  setSqm(key: 'minSqm' | 'maxSqm', event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.filters.update((f) => ({ ...f, [key]: text === '' ? null : Number(text) }));
  }
}
