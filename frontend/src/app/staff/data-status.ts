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

@Component({
  selector: 'app-data-status',
  imports: [DemoBadge],
  template: `
    <p class="data-status" [class.not-current]="status() !== 'current'" role="status">
      <span aria-hidden="true">{{ icons[status()] }}</span>
      <strong>{{ text() }}</strong>
      @if (source.demo) { <app-demo-badge /> }
    </p>
  `,
})
export class DataStatusBar {
  readonly source = inject(OPS_SOURCE);
  readonly icons = ICONS;
  readonly status = computed(() => dataStatus({ step: this.source.snapshot().step, ...this.source.feed() }));
  readonly text = computed(() => statusText(this.status(), this.source.snapshot().step));
}
