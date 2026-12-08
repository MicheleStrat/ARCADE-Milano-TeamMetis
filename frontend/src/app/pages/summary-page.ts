import { Component, computed, inject } from '@angular/core';
import { SessionStore } from '../auth/session.store';
import { latestEdition } from '../data/aggregate';
import { loadRows } from '../data/load-rows';
import { KPI } from '../data/sources';
import { DASH, decimal, money, signedPercent } from '../format/format';
import { DemoBadge, StateBox } from '../shared/ui';

@Component({
  selector: 'app-summary-page',
  imports: [DemoBadge, StateBox],
  template: `
    <h1>Riepilogo @if (source.demo) { <app-demo-badge /> }</h1>
    @if (session.profile(); as profile) {
      <p>{{ profile.legalName }} · {{ profile.exhibitorCode }} · {{ profile.categoryName }}</p>
    }
    @if (source.demo) {
      <p class="warning">Il profilo è reale; i numeri qui sotto sono inventati e non sono quelli di questo espositore.</p>
    }
    @if (data.state().kind !== 'ready') {
      <app-state-box [kind]="data.state().kind === 'error' ? 'error' : 'loading'" (retry)="data.reload()" />
    } @else if (latest(); as last) {
      <h2>Edizione {{ last.editionYear }}</h2>
      <div class="tiles">
        @for (tile of tiles(); track tile.label) {
          <section class="panel tile">
            <h3>{{ tile.label }}</h3>
            <p class="big">{{ tile.value }}</p>
            @if (tile.value === dash) { <p class="hint">Dato non disponibile</p> }
          </section>
        }
      </div>
      <section class="panel">
        <h2>Confronto tra edizioni</h2>
        <p class="hint">Importi IVA esclusa. “—” indica un dato non disponibile.</p>
        <table class="comparison">
          <thead>
            <tr>
              <th scope="col">Anno</th><th scope="col">Visite</th><th scope="col">Visite al m²</th>
              <th scope="col">Superficie (m²)</th><th scope="col">Netto</th>
              <th scope="col">Variazione visite</th><th scope="col">Variazione netto</th>
              <th scope="col">Rispetto a</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.editionYear) {
              <tr>
                <th scope="row">{{ row.editionYear }}</th>
                <td>{{ decimal(row.visits) }}</td>
                <td>{{ decimal(row.visitsPerSqm) }}</td>
                <td>{{ decimal(row.sqm) }}</td>
                <td>{{ money(row.contractedNet) }}</td>
                <td>{{ percent(row.visitsDeltaPct) }}</td>
                <td>{{ percent(row.contractedNetDeltaPct) }}</td>
                <td>{{ row.prevYear ?? 'nessuna edizione precedente' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    } @else {
      <app-state-box kind="empty" />
    }
  `,
})
export class SummaryPage {
  readonly session = inject(SessionStore);
  readonly source = inject(KPI);
  readonly data = loadRows(this.source);
  readonly dash = DASH;
  readonly decimal = decimal;
  readonly money = money;
  readonly percent = signedPercent;

  readonly rows = computed(() => {
    const state = this.data.state();
    return state.kind === 'ready' ? [...state.rows].sort((a, b) => b.editionYear - a.editionYear) : [];
  });
  readonly latest = computed(() => latestEdition(this.rows()));
  readonly tiles = computed(() => {
    const last = this.latest();
    return last
      ? [
          { label: 'Visite', value: decimal(last.visits) },
          { label: 'Visite al m²', value: decimal(last.visitsPerSqm) },
          { label: 'Superficie (m²)', value: decimal(last.sqm) },
          { label: 'Netto contratto (IVA esclusa)', value: money(last.contractedNet) },
        ]
      : [];
  });
}
