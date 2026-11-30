import { Component, computed, inject } from '@angular/core';
import { loadRows } from '../data/load-rows';
import { PortalContract } from '../data/models';
import { CONTRACTS } from '../data/sources';
import { CONTRACT_STATUS, DASH, dateIt, isoDay, money, paymentStatus, ratioPercent } from '../format/format';
import { DemoBadge, StateBox } from '../shared/ui';

@Component({
  selector: 'app-contract-page',
  imports: [DemoBadge, StateBox],
  template: `
    <h1>Contratto @if (source.demo) { <app-demo-badge /> }</h1>
    <p class="hint">Importi in euro, IVA esclusa. “—” indica un dato non disponibile.</p>
    @if (data.state().kind !== 'ready') {
      <app-state-box [kind]="data.state().kind === 'error' ? 'error' : 'loading'" (retry)="data.reload()" />
    } @else {
      @for (c of contracts(); track c.contractId) {
        <section class="panel">
          <h2>{{ c.contractNumber }} · Edizione {{ c.editionYear }} · {{ status[c.status] }}</h2>
          <dl>
            <dt>Firmato il</dt><dd>{{ c.signedOn ? dateIt(c.signedOn) : dash + ' (non firmato o data non disponibile)' }}</dd>
            <dt>Stand</dt><dd>{{ c.stands || dash + ' (nessuno stand indicato)' }}</dd>
            <dt>Prezzo di listino</dt><dd>{{ money(c.listAmount) }}</dd>
            <dt>Sconto</dt><dd>{{ discount(c.discountPct) }}</dd>
            <dt>Netto</dt><dd>{{ money(c.netAmount) }}</dd>
          </dl>
          <h3>Pagamenti</h3>
          <dl>
            <dt>Acconto</dt><dd>{{ deposit(c) }}</dd>
            <dt>Saldo</dt><dd>{{ balance(c) }}</dd>
          </dl>
        </section>
      } @empty {
        <app-state-box kind="empty" />
      }
    }
  `,
})
export class ContractPage {
  readonly source = inject(CONTRACTS);
  readonly data = loadRows(this.source);
  readonly status = CONTRACT_STATUS;
  readonly dash = DASH;
  readonly dateIt = dateIt;
  readonly money = money;
  readonly discount = ratioPercent;
  private readonly today = isoDay(new Date());

  readonly contracts = computed(() => {
    const state = this.data.state();
    return state.kind === 'ready' ? [...state.rows].sort((a, b) => b.editionYear - a.editionYear) : [];
  });

  deposit(c: PortalContract): string {
    return paymentStatus(c.depositPaidOn, c.depositDueOn, c.status, this.today);
  }

  balance(c: PortalContract): string {
    return paymentStatus(c.balancePaidOn, c.balanceDueOn, c.status, this.today);
  }
}
