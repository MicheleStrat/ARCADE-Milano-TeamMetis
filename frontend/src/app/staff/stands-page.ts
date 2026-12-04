import { Component, computed, inject } from '@angular/core';
import { decimal, hourText } from '../format/format';
import { StateBox } from '../shared/ui';
import { OPS_SOURCE } from './ops-source';
import { STEP_MINUTES } from './rules';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

@Component({
  selector: 'app-stands-page',
  imports: [StateBox],
  template: `
    <h1>Stand</h1>
    <p class="hint">Solo numeri complessivi, con stand inventati. Una visita non è un contatto.</p>
    @if (!hours().length) {
      <app-state-box kind="empty" />
    } @else {
      <section class="panel">
        <h2>Visite per ora, tutti gli stand</h2>
        <ul class="bars">
          @for (slot of hours(); track slot.hour) {
            <li>
              <span>dalle {{ hourText(slot.hour) }}</span>
              <span class="bar" aria-hidden="true"><i [style.width.%]="(slot.visits / peak()) * 100"></i></span>
              <strong>{{ decimal(slot.visits) }}</strong>
            </li>
          }
        </ul>
        <p class="hint">L’ora in corso è parziale.</p>
      </section>
      <section class="panel ranking">
        <h2>Stand più visitati</h2>
        <table class="numbers">
          <thead><tr><th scope="col">Stand</th><th scope="col">Visite</th></tr></thead>
          <tbody>
            @for (row of ranking(); track row.code) {
              <tr><th scope="row">{{ row.code }}</th><td>{{ decimal(row.visits) }}</td></tr>
            }
          </tbody>
        </table>
      </section>
    }
  `,
})
export class StandsPage {
  private readonly source = inject(OPS_SOURCE);
  readonly decimal = decimal;
  readonly hourText = hourText;

  readonly ranking = computed(() =>
    this.source.snapshot().step === 0
      ? []
      : this.source.snapshot().stands
          .map((s) => ({ code: s.code, visits: sum(s.visits) }))
          .sort((a, b) => b.visits - a.visits || a.code.localeCompare(b.code)));

  readonly hours = computed(() => {
    const { stands, step } = this.source.snapshot();
    const totals = new Map<number, number>();
    for (let i = 0; i < step; i++) {
      const hour = Math.floor((9 * 60 + i * STEP_MINUTES) / 60);
      totals.set(hour, (totals.get(hour) ?? 0) + sum(stands.map((s) => s.visits[i])));
    }
    return [...totals].map(([hour, visits]) => ({ hour, visits }));
  });

  readonly peak = computed(() => Math.max(1, ...this.hours().map((h) => h.visits)));
}
