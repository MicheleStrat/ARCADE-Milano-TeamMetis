import { Component, computed, inject, signal } from '@angular/core';
import { DASH, decimal } from '../format/format';
import { OPS_SOURCE, PavilionCode } from './ops-source';
import { DWELL_OPTIONS, MAX_CAPACITY, Trend, dataStatus, stepTime } from './rules';
import { StaffSettings } from './settings';
import { pavilionViews } from './views';

const TRENDS = { up: '↑ in aumento', down: '↓ in calo', stable: '→ stabile' };

@Component({
  selector: 'app-crowd-page',
  template: `
    <h1>Affollamento</h1>
    <p class="hint">Presenze stimate: persone entrate negli ultimi {{ settings.dwell() }} minuti. I padiglioni non si sommano.</p>

    <div class="pavilions">
      @for (view of views(); track view.code) {
        <section class="panel pavilion" [class.over]="view.over">
          <h2>{{ view.name }}</h2>
          <p class="huge">{{ view.percent === null ? dash : view.percent + '%' }}</p>
          <!-- La riga c'è sempre: quando scatta l'allarme il resto del riquadro non si sposta. -->
          <p class="alarm-tag">@if (view.over) { <span aria-hidden="true">⚠</span> ALLARME: 90% o oltre }</p>
          @if (view.presence === null) {
            <p class="hint">Dato non disponibile: nessuna stima ricevuta.</p>
          } @else {
            <p><strong>{{ decimal(view.presence) }}</strong> presenze stimate su {{ decimal(view.capacity) }}</p>
            <p>Ultima mezz’ora: {{ trend(view.trend) }}</p>
            @if (status() !== 'current') { <p class="old-data">Dati delle {{ time() }}, non attuali</p> }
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
            <input [id]="'capacity-' + view.code" inputmode="numeric" autocomplete="off" [value]="view.capacity"
              [attr.aria-invalid]="invalid() === view.code"
              [attr.aria-describedby]="invalid() === view.code ? 'capacity-error' : null"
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
      @for (view of views(); track view.code) {
        @if (invalid() === view.code) {
          <p class="error" id="capacity-error" role="alert"><span aria-hidden="true">⚠</span>
            {{ view.name }}: la capienza deve essere un numero intero da 1 a {{ maxCapacity }}.
            Resta {{ decimal(view.capacity) }}.</p>
        }
      }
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
  readonly invalid = signal<PavilionCode | null>(null);

  readonly status = computed(() => dataStatus({ step: this.source.snapshot().step, ...this.source.feed() }));
  readonly time = computed(() => (this.source.snapshot().step ? stepTime(this.source.snapshot().step) : DASH));
  readonly views = computed(() =>
    pavilionViews(this.source.snapshot(), this.settings.capacities(), this.settings.dwell()));

  trend(trend: Trend): string {
    return trend ? TRENDS[trend] : `${DASH} (non disponibile)`;
  }

  setCapacity(code: PavilionCode, event: Event): void {
    const input = event.target as HTMLInputElement;
    const accepted = this.settings.setCapacity(code, input.value);
    this.invalid.set(accepted ? null : code);
    input.value = String(this.settings.capacities()[code]);
  }

  setDwell(event: Event): void {
    this.settings.setDwell(Number((event.target as HTMLSelectElement).value));
  }
}
