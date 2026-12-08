import { Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { money } from '../format/format';
import { StateBox } from '../shared/ui';
import { loadCatalog } from './public-api';

@Component({
  selector: 'app-landing-page',
  imports: [RouterLink, StateBox],
  template: `
    <h1>Esponi ad ARCADE Milano @if (catalog()?.editionYear; as year) { {{ year }} }</h1>
    <p>Videogiochi, esport, indie e cosplay: scegli il padiglione, guarda gli stand liberi e invia una richiesta.</p>
    <p class="hint">Testi in bozza. Prezzi da confermare, IVA esclusa.</p>
    @if (data.state().kind !== 'ready') {
      <app-state-box [kind]="data.state().kind === 'error' ? 'error' : 'loading'" (retry)="data.reload()" />
    } @else if (!catalog()?.pavilions?.length) {
      <p>Al momento non ci sono stand in vendita.</p>
    } @else {
      <div class="tiles">
        @for (p of catalog()!.pavilions; track p.code) {
          <section class="panel tile">
            <h2>{{ p.code }} · {{ p.name }}</h2>
            <p class="big">{{ p.pricePerSqm === null ? 'su richiesta' : money(p.pricePerSqm) }}</p>
            @if (p.pricePerSqm !== null) { <p class="hint">al metro quadrato</p> }
          </section>
        }
      </div>
      <p><a class="cta" routerLink="/espositori/stand">Guarda gli stand disponibili</a></p>
    }
  `,
})
export class LandingPage {
  readonly data = loadCatalog();
  readonly money = money;
  readonly catalog = computed(() => {
    const state = this.data.state();
    return state.kind === 'ready' ? state.catalog : null;
  });
}
