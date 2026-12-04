import { Component, computed, inject, signal } from '@angular/core';
import { byDayHour, byStand, totalVisits, yearsDesc } from '../data/aggregate';
import { loadRows } from '../data/load-rows';
import { VISITS } from '../data/sources';
import { dateIt, decimal, hourText } from '../format/format';
import { DemoBadge, StateBox } from '../shared/ui';

@Component({
  selector: 'app-visits-page',
  imports: [DemoBadge, StateBox],
  template: `
    <h1>Visite @if (source.demo) { <app-demo-badge /> }</h1>
    <p class="hint">Una visita non è un contatto.</p>
    @if (data.state().kind !== 'ready') {
      <app-state-box [kind]="data.state().kind === 'error' ? 'error' : 'loading'" (retry)="data.reload()" />
    } @else if (!years().length) {
      <app-state-box kind="empty" />
    } @else {
      <label class="picker">Edizione
        <select (change)="choose($event)">
          @for (y of years(); track y) { <option [value]="y" [selected]="y === year()">{{ y }}</option> }
        </select>
      </label>
      <section class="panel tile">
        <h2>Totale visite</h2>
        <p class="big">{{ decimal(total()) }}</p>
      </section>
      <section class="panel">
        <h2>Andamento per giorno e ora</h2>
        <ul class="bars">
          @for (slot of slots(); track slot.date + slot.hour) {
            <li>
              <span>{{ dateIt(slot.date) }} · {{ hourText(slot.hour) }}</span>
              <span class="bar" aria-hidden="true"><i [style.width.%]="(slot.visits / peak()) * 100"></i></span>
              <strong>{{ decimal(slot.visits) }}</strong>
            </li>
          }
        </ul>
      </section>
      <section class="panel">
        <h2>Per stand</h2>
        <table class="numbers">
          <thead><tr><th scope="col">Stand</th><th scope="col">Visite</th></tr></thead>
          <tbody>
            @for (row of stands(); track row.standCode) {
              <tr><th scope="row">{{ row.standCode }}</th><td>{{ decimal(row.visits) }}</td></tr>
            }
          </tbody>
        </table>
      </section>
    }
  `,
})
export class VisitsPage {
  readonly source = inject(VISITS);
  readonly data = loadRows(this.source);
  readonly dateIt = dateIt;
  readonly decimal = decimal;
  readonly hourText = hourText;
  private readonly chosen = signal<number | null>(null);

  private readonly all = computed(() => {
    const state = this.data.state();
    return state.kind === 'ready' ? state.rows : [];
  });
  readonly years = computed(() => yearsDesc(this.all()));
  readonly year = computed(() => this.chosen() ?? this.years()[0]);
  private readonly selected = computed(() => this.all().filter((r) => r.editionYear === this.year()));
  readonly total = computed(() => totalVisits(this.selected()));
  readonly slots = computed(() => byDayHour(this.selected()));
  readonly peak = computed(() => Math.max(1, ...this.slots().map((s) => s.visits)));
  readonly stands = computed(() => byStand(this.selected()));

  choose(event: Event): void {
    this.chosen.set(Number((event.target as HTMLSelectElement).value));
  }
}
