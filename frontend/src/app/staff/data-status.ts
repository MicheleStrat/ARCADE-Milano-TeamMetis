import { Component, computed, inject } from '@angular/core';
import { DemoBadge } from '../shared/ui';
import { OPS_SOURCE } from './ops-source';
import { DataStatus, dataStatus, stepTime } from './rules';

export function statusText(status: DataStatus, step: number): string {
  if (status === 'waiting') return 'In attesa dei dati';
  if (step === 0) {
    return status === 'paused' ? 'Simulazione in pausa: nessun dato ricevuto' : 'Dati non aggiornati: nessun dato ricevuto';
  }
  const time = stepTime(step);
  return {
    current: `Aggiornato alle ${time} (ora simulata)`,
    paused: `Simulazione in pausa. Dati fermi alle ${time}`,
    stale: `Dati non aggiornati dalle ${time}`,
    finished: `Giornata simulata conclusa. Ultimi dati alle ${time}`,
  }[status];
}

const ICONS: Record<DataStatus, string> = { waiting: '…', current: '●', paused: '❚❚', stale: '⚠', finished: '■' };

const SPOKEN: Record<DataStatus, string> = {
  waiting: 'In attesa dei dati',
  current: 'Dati aggiornati',
  paused: 'Simulazione in pausa',
  stale: 'Dati non aggiornati',
  finished: 'Giornata simulata conclusa',
};

@Component({
  selector: 'app-data-status',
  imports: [DemoBadge],
  template: `
    <p class="data-status" [class.not-current]="status() !== 'current'">
      <span aria-hidden="true">{{ icons[status()] }}</span>
      <strong>{{ text() }}</strong>
      @if (source.demo) { <app-demo-badge /> }
    </p>
    <!-- Ai lettori di schermo si annunciano i cambi di stato, non l'orario a ogni aggiornamento. -->
    <p class="sr-only" role="status">{{ spoken[status()] }}</p>
  `,
})
export class DataStatusBar {
  readonly source = inject(OPS_SOURCE);
  readonly icons = ICONS;
  readonly spoken = SPOKEN;
  readonly status = computed(() => dataStatus({ step: this.source.snapshot().step, ...this.source.feed() }));
  readonly text = computed(() => statusText(this.status(), this.source.snapshot().step));
}
