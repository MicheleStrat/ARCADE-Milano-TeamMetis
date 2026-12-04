import { Component, computed, effect, inject, signal } from '@angular/core';
import { DASH } from '../format/format';
import { OPS_SOURCE, PavilionCode } from './ops-source';
import { dataStatus, stepTime } from './rules';
import { StaffSettings } from './settings';
import { alertsOf, pavilionViews } from './views';

/**
 * Fascia degli avvisi, in cima a TUTTE le pagine dello staff. Il testo visibile cambia a ogni passo e non
 * è annunciato; ai lettori di schermo si annunciano solo gli allarmi nuovi.
 */
@Component({
  selector: 'app-alert-band',
  template: `
    <section class="alerts" aria-label="Avvisi di affollamento">
      @for (view of alerts(); track view.code) {
        <p class="alert-line"><span aria-hidden="true">⚠</span>
          <strong>ALLARME {{ view.name }}: {{ view.percent }}%</strong>
          @if (status() !== 'current') { <span>(dati delle {{ time() }})</span> }
        </p>
      } @empty {
        @if (status() === 'current') {
          <p class="all-clear">Nessun padiglione al 90% o oltre (stima delle {{ time() }})</p>
        } @else {
          <p class="all-clear unknown">La situazione attuale non è nota.</p>
        }
      }
    </section>
    <p class="sr-only" aria-live="assertive">{{ announcement() }}</p>
  `,
})
export class AlertBand {
  private readonly source = inject(OPS_SOURCE);
  private readonly settings = inject(StaffSettings);
  readonly announcement = signal('');
  private inAlarm = new Set<PavilionCode>();

  readonly status = computed(() => dataStatus({ step: this.source.snapshot().step, ...this.source.feed() }));
  readonly time = computed(() => (this.source.snapshot().step ? stepTime(this.source.snapshot().step) : DASH));
  readonly alerts = computed(() =>
    alertsOf(pavilionViews(this.source.snapshot(), this.settings.capacities(), this.settings.dwell())));

  constructor() {
    effect(() => {
      const alerts = this.alerts();
      const added = alerts.filter((view) => !this.inAlarm.has(view.code));
      const someEnded = [...this.inAlarm].some((code) => !alerts.some((view) => view.code === code));
      this.inAlarm = new Set(alerts.map((view) => view.code));
      if (added.length) {
        this.announcement.set(`Nuovo allarme: ${added.map((view) => view.name).join(', ')} al 90% o oltre`);
      } else if (someEnded) {
        // Svuotando la zona, lo stesso allarme verrà annunciato di nuovo se ritorna.
        this.announcement.set('');
      }
    });
  }
}
