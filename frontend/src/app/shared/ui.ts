import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-demo-badge',
  template: `<span class="badge">dati demo</span>`,
})
export class DemoBadge {}

@Component({
  selector: 'app-state-box',
  template: `
    <section class="panel state" aria-live="polite">
      @switch (kind()) {
        @case ('loading') { <p class="loading">Caricamento…</p> }
        @case ('error') {
          <p class="error"><span aria-hidden="true">⚠</span> Non è stato possibile caricare i dati.</p>
          <button type="button" (click)="retry.emit()">Riprova</button>
        }
        @case ('empty') { <p>Nessun dato disponibile.</p> }
      }
    </section>
  `,
})
export class StateBox {
  readonly kind = input.required<'loading' | 'error' | 'empty'>();
  readonly retry = output<void>();
}
