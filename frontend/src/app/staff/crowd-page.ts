import { Component, computed, inject, signal } from '@angular/core';
import { DASH, decimal } from '../format/format';
import { OPS_SOURCE, PavilionCode } from './ops-source';
import { DWELL_OPTIONS, MAX_CAPACITY, Trend, dataStatus, stepTime } from './rules';
import { StaffSettings } from './settings';
import { alertsOf, pavilionViews } from './views';

const TRENDS = { up: '↑ in aumento', down: '↓ in calo', stable: '→ stabile' };

@Component({
  selector: 'app-crowd-page',
  template: `
    <h1>Affollamento</h1>
    <p class="hint">Presenze stimate: persone entrate negli ultimi {{ settings.dwell() }} minuti. I padiglioni non si sommano.</p>

    <section class="alerts" aria-live="assertive">
      @for (view of alerts(); track view.code) {
        <p class="alert-line"><span aria-hidden="true">⚠</span>
          <strong>ALLARME {{ view.name }}: {{ view.percent }}%</strong>
          @if (status() !== 'current') { <span>(dati delle {{ time() }})</span> }
        </p>
      } @empty {
        @if (status() === 'current') {
          <p class="all-clear">Nessun padiglione al 90% o oltre (stima delle {{ time() }})</p>
        } @else {
          <p class="panel">La situazione attuale non è nota.</p>
        }
      }
    </section>

    <div class="pavilions">
      @for (view of views(); track view.code) {
        <section class="panel pavilion" [class.over]="view.over">
          <h2>{{ view.name }}</h2>
          <p class="huge">{{ view.percent === null ? dash : view.percent + '%' }}</p>
          @if (view.over) { <p class="alarm-tag"><span aria-hidden="true">⚠</span> ALLARME: 90% o oltre</p> }
          @if (view.presence === null) {
            <p class="hint">Dato non disponibile: nessuna stima ricevuta.</p>
          } @else {
            <p><strong>{{ decimal(view.presence) }}</strong> presenze stimate su {{ decimal(view.capacity) }}</p>
            <p>Ultima mezz’ora: {{ trend(view.trend) }}</p>
          }
        </section>
      }
    </div>

    <section class="panel">
      <h2>Impostazioni di prova</h2>
      <p class="warning"><strong>Capienze di prova, valide solo su questa schermata.</strong> I valori iniziali sono inventati.</p>
      <div class="settings">
        @for (view of views(); track view.code) {
          <label [for]="'capacity-' + view.code">Capienza {{ view.name }}
            <input [id]="'capacity-' + view.code" inputmode="numeric" [value]="view.capacity"
              (change)="setCapacity(view.code, $event)" />
          </label>
        }
        <label for="dwell">Permanenza ipotizzata (minuti)
          <select id="dwell" (change)="setDwell($event)">
            @for (option of dwellOptions; track option) {
              <option [value]="option" [selected]="option === settings.dwell()">{{ option }}</option>
            }
          </select>
        </label>
      </div>
      @if (invalid()) { <p role="alert">La capienza deve essere un numero intero da 1 a {{ maxCapacity }}.</p> }
    </section>
  `,
})
export class CrowdPage {
  private readonly source = inject(OPS_SOURCE);
  readonly settings = inject(StaffSettings);
  readonly dash = DASH;
  readonly decimal = decimal;
  readonly dwellOptions = DWELL_OPTIONS;
  readonly maxCapacity = MAX_CAPACITY;
  readonly invalid = signal(false);

  readonly status = computed(() => dataStatus({ step: this.source.snapshot().step, ...this.source.feed() }));
  readonly time = computed(() => (this.source.snapshot().step ? stepTime(this.source.snapshot().step) : DASH));
  readonly views = computed(() =>
    pavilionViews(this.source.snapshot(), this.settings.capacities(), this.settings.dwell()));
  readonly alerts = computed(() => alertsOf(this.views()));

  trend(trend: Trend): string {
    return trend ? TRENDS[trend] : `${DASH} (non disponibile)`;
  }

  setCapacity(code: PavilionCode, event: Event): void {
    const input = event.target as HTMLInputElement;
    const accepted = this.settings.setCapacity(code, input.value);
    this.invalid.set(!accepted);
    input.value = String(this.settings.capacities()[code]);
  }

  setDwell(event: Event): void {
    this.settings.setDwell(Number((event.target as HTMLSelectElement).value));
  }
}
