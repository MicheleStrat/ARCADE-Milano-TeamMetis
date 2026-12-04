import { Component, computed, inject } from '@angular/core';
import { loadRows } from '../data/load-rows';
import { ContractStatus, PortalContract } from '../data/models';
import { CONTRACTS } from '../data/sources';
import { CONTRACT_STATUS, DASH, dateIt, isOverdue, isoDay, money, paymentStatus, ratioPercent } from '../format/format';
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
          <h2>{{ c.contractNumber }} · Edizione {{ c.editionYear }} <span class="chip">{{ status[c.status] }}</span></h2>
          <dl>
            <dt>Firmato il</dt><dd>{{ c.signedOn ? dateIt(c.signedOn) : dash + ' (non firmato o data non disponibile)' }}</dd>
            <dt>Stand</dt><dd>{{ c.stands || dash + ' (nessuno stand indicato)' }}</dd>
            <dt>Prezzo di listino</dt><dd>{{ money(c.listAmount) }}</dd>
            <dt>Sconto</dt><dd>{{ discount(c.discountPct) }}</dd>
            <dt>Netto</dt><dd>{{ money(c.netAmount) }}</dd>
          </dl>
          <h3>Pagamenti</h3>
          <dl>
            @for (payment of payments(c); track payment.label) {
              <dt>{{ payment.label }}</dt>
              <dd [class.overdue]="payment.overdue">
                @if (payment.overdue) { <span aria-hidden="true">⚠</span> }
                {{ payment.text }}
              </dd>
            }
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

  payments(c: PortalContract) {
    return [
      this.payment('Acconto', c.depositPaidOn, c.depositDueOn, c.status),
      this.payment('Saldo', c.balancePaidOn, c.balanceDueOn, c.status),
    ];
  }

  private payment(label: string, paidOn: string | null, dueOn: string | null, status: ContractStatus) {
    return {
      label,
      text: paymentStatus(paidOn, dueOn, status, this.today),
      overdue: isOverdue(paidOn, dueOn, status, this.today),
    };
  }
}
