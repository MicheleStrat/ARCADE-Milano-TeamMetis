import { Component, computed, inject } from '@angular/core';
import { DASH, decimal } from '../format/format';
import { OPS_SOURCE } from './ops-source';
import { DAY_STEPS, stepTime } from './rules';
import { StaffSettings } from './settings';
import { pavilionViews } from './views';

const WIDTH = 660;
const HEIGHT = 200;
const DASHES = ['', '8 5', '2 4']; // le linee si distinguono anche senza colore

@Component({
  selector: 'app-entries-page',
  template: `
    <h1>Ingressi e andamento</h1>
    <div class="tiles">
      <section class="panel tile">
        <h2>Ingressi in fiera fino alle {{ time() }}</h2>
        <p class="big">{{ hall() === null ? dash : decimal(hall()) }}</p>
        <p class="hint">
          @if (hall() === null) { Dato non disponibile. }
          Dati inventati: persone contate una volta al giorno (un Family conta le persone, fino a quattro).
        </p>
      </section>
      @for (view of views(); track view.code) {
        <section class="panel tile">
          <h2>Ingressi ai varchi · {{ view.name }}</h2>
          <p class="big">{{ view.entriesTotal === null ? dash : decimal(view.entriesTotal) }}</p>
          <p class="hint">
            @if (view.peak; as peak) { Picco stimato: {{ decimal(peak.value) }} alle {{ stepTime(peak.step) }} }
            @else { Dato non disponibile. }
          </p>
        </section>
      }
    </div>

    @if (rows().length) {
      <section class="panel">
        <h2>Presenze stimate nella giornata</h2>
        <p class="hint">Ogni linea è un padiglione: i padiglioni non si sommano.</p>
        <p class="chart-scale hint">Scala: linea in alto = {{ decimal(top()) }} presenze stimate, linea in basso = 0.</p>
        <svg class="chart" [attr.viewBox]="'0 0 ' + width + ' ' + height" role="img"
          aria-label="Grafico delle presenze stimate; gli stessi valori sono nella tabella qui sotto">
          <line class="grid" x1="0" y1="3" [attr.x2]="width" y2="3" />
          <line class="grid" x1="0" [attr.y1]="height - 3" [attr.x2]="width" [attr.y2]="height - 3" />
          @for (line of lines(); track line.code) {
            <polyline [attr.points]="line.points" [attr.stroke-dasharray]="line.dash" />
          }
        </svg>
        <p class="chart-axis"><span>{{ stepTime(1) }}</span><span>{{ stepTime(17) }}</span><span>{{ stepTime(lastStep) }}</span></p>
        <ul class="legend">
          @for (line of lines(); track line.code) {
            <li>
              <svg width="36" height="8" aria-hidden="true">
                <line x1="0" y1="4" x2="36" y2="4" [attr.stroke-dasharray]="line.dash" />
              </svg>
              {{ line.name }}
            </li>
          }
        </ul>
        <details>
          <summary>Valori in tabella</summary>
          <div class="table-scroll" tabindex="0" role="region" aria-label="Valori del grafico">
          <table class="numbers">
            <thead>
              <tr><th scope="col">Ora</th>@for (view of views(); track view.code) { <th scope="col">{{ view.name }} (stima)</th> }</tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.time) {
                <tr><th scope="row">{{ row.time }}</th>@for (value of row.values; track $index) { <td>{{ decimal(value) }}</td> }</tr>
              }
            </tbody>
          </table>
          </div>
        </details>
      </section>
    }
  `,
})
export class EntriesPage {
  private readonly source = inject(OPS_SOURCE);
  private readonly settings = inject(StaffSettings);
  readonly dash = DASH;
  readonly decimal = decimal;
  readonly stepTime = stepTime;
  readonly width = WIDTH;
  readonly height = HEIGHT;

  readonly views = computed(() =>
    pavilionViews(this.source.snapshot(), this.settings.capacities(), this.settings.dwell()));
  readonly time = computed(() => (this.source.snapshot().step ? stepTime(this.source.snapshot().step) : DASH));
  readonly hall = computed(() => {
    const entries = this.source.snapshot().hallEntries;
    return entries.length ? entries.reduce((a, b) => a + b, 0) : null;
  });
  readonly lastStep = DAY_STEPS;
  readonly top = computed(() => Math.max(1, ...this.views().flatMap((v) => v.series)));
  readonly lines = computed(() => {
    const top = this.top();
    return this.views().map((view, index) => ({
      code: view.code,
      name: view.name,
      dash: DASHES[index % DASHES.length],
      points: view.series
        .map((value, i) => `${(i / (DAY_STEPS - 1)) * WIDTH},${HEIGHT - (value / top) * (HEIGHT - 6) - 3}`)
        .join(' '),
    }));
  });
  readonly rows = computed(() =>
    Array.from({ length: this.source.snapshot().step }, (_, i) => ({
      time: stepTime(i + 1),
      values: this.views().map((view) => view.series[i]),
    })));
}
