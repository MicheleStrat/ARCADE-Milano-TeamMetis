import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionStore } from '../auth/session.store';
import { latestEdition } from '../data/aggregate';
import { loadRows } from '../data/load-rows';
import { PortalContract, PortalKpi } from '../data/models';
import { CONTRACTS, KPI } from '../data/sources';
import {
  CONTRACT_STATUS, DASH, dateIt, decimal, isOverdue, isoDay, paymentStatus, signedPercent,
} from '../format/format';
import { DemoBadge, StateBox } from '../shared/ui';

/** Le rate ancora da pagare per data di scadenza: così le scadute vengono prima. In fondo quelle senza data. */
function pendingPayments(contracts: PortalContract[], today: string) {
  return contracts
    .filter((c) => c.status !== 'CANCELLED')
    .flatMap((c) =>
      [
        { label: 'Acconto', paidOn: c.depositPaidOn, dueOn: c.depositDueOn },
        { label: 'Saldo', paidOn: c.balancePaidOn, dueOn: c.balanceDueOn },
      ]
        .filter((p) => !p.paidOn)
        .map((p) => ({
          id: `${c.contractId}-${p.label}`,
          label: `${p.label} ${c.editionYear}`,
          contractNumber: c.contractNumber,
          dueOn: p.dueOn,
          text: paymentStatus(p.paidOn, p.dueOn, c.status, today),
          overdue: isOverdue(p.paidOn, p.dueOn, c.status, today),
        })),
    )
    .sort((a, b) => (a.dueOn ?? '9999-99-99').localeCompare(b.dueOn ?? '9999-99-99'));
}

@Component({
  selector: 'app-home-page',
  imports: [DemoBadge, RouterLink, StateBox],
  template: `
    <h1>Home</h1>
    @if (session.profile(); as profile) {
      <p>{{ profile.legalName }} · {{ profile.exhibitorCode }} · {{ profile.categoryName }}</p>
    }
    @if (contractSource.demo || kpiSource.demo) {
      <p class="warning">Il profilo è reale; le parti segnate “dati demo” sono inventate e non descrivono questo espositore.</p>
    }

    <div data-part="da-fare">
      <h2>Da fare @if (contractSource.demo) { <app-demo-badge /> }</h2>
      @if (contracts.state().kind !== 'ready') {
        <app-state-box [kind]="contracts.state().kind === 'error' ? 'error' : 'loading'" (retry)="contracts.reload()" />
      } @else if (!all().length) {
        <app-state-box kind="empty" />
      } @else {
        <section class="panel">
          @if (pending().length) {
            <ul class="todo">
              @for (payment of pending(); track payment.id) {
                <li [class.overdue]="payment.overdue">
                  <span><strong>{{ payment.label }}</strong> · {{ payment.contractNumber }}</span>
                  <span class="when">
                    @if (payment.overdue) { <span aria-hidden="true">⚠</span> }
                    {{ payment.text }}
                  </span>
                </li>
              }
            </ul>
          } @else {
            <p>Nessun pagamento in sospeso.</p>
          }
          <a routerLink="/contratto">Vai al contratto</a>
        </section>
      }
    </div>

    <div class="tiles">
      @if (all().length) {
        <section class="panel tile" data-part="stand">
          <h2>{{ standTitle() }} @if (contractSource.demo) { <app-demo-badge /> }</h2>
          @for (c of current(); track c.contractId) {
            <p class="big">{{ c.stands || dash }}</p>
            @if (!c.stands) { <p class="hint">nessuno stand indicato</p> }
            <p>{{ c.contractNumber }} <span class="chip">{{ status[c.status] }}</span></p>
            <p class="hint">{{ signature(c) }}</p>
          } @empty {
            <p>Nessun contratto attivo.</p>
          }
        </section>
      }
      @if (latest(); as last) {
        <section class="panel tile" data-part="ultima-edizione">
          <h2>Ultima edizione ({{ last.editionYear }}) @if (kpiSource.demo) { <app-demo-badge /> }</h2>
          <p class="big">{{ decimal(last.visits) }}</p>
          <p class="hint">{{ last.visits === null ? 'Dato non disponibile' : 'visite' }}</p>
          <p>{{ trend(last) }}</p>
          <a routerLink="/riepilogo">Vai al riepilogo</a>
        </section>
      } @else {
        <div data-part="ultima-edizione">
          <h2>Ultima edizione @if (kpiSource.demo) { <app-demo-badge /> }</h2>
          <app-state-box [kind]="kpiBox()" (retry)="kpi.reload()" />
        </div>
      }
    </div>
  `,
})
export class HomePage {
  readonly session = inject(SessionStore);
  readonly contractSource = inject(CONTRACTS);
  readonly kpiSource = inject(KPI);
  readonly contracts = loadRows(this.contractSource);
  readonly kpi = loadRows(this.kpiSource);
  readonly status = CONTRACT_STATUS;
  readonly dash = DASH;
  readonly decimal = decimal;
  private readonly today = isoDay(new Date());

  readonly all = computed(() => {
    const state = this.contracts.state();
    return state.kind === 'ready' ? state.rows : [];
  });
  readonly pending = computed(() => pendingPayments(this.all(), this.today));
  /** I contratti non annullati dell'edizione più recente: di solito uno. */
  readonly current = computed(() => {
    const active = this.all().filter((c) => c.status !== 'CANCELLED');
    const year = Math.max(...active.map((c) => c.editionYear));
    return active.filter((c) => c.editionYear === year);
  });
  readonly standTitle = computed(() => {
    const first = this.current()[0];
    return first ? `Il tuo stand (${first.editionYear})` : 'Il tuo stand';
  });
  readonly latest = computed(() => {
    const state = this.kpi.state();
    return state.kind === 'ready' ? latestEdition(state.rows) : undefined;
  });
  readonly kpiBox = computed(() => {
    const kind = this.kpi.state().kind;
    return kind === 'ready' ? 'empty' : kind;
  });

  signature(c: PortalContract): string {
    if (c.status === 'DRAFT') return 'Contratto in bozza, non ancora firmato.';
    return c.signedOn ? `Firmato il ${dateIt(c.signedOn)}` : 'Data di firma non disponibile.';
  }

  trend(row: PortalKpi): string {
    if (row.prevYear === null) return 'Nessuna edizione precedente';
    if (row.visitsDeltaPct === null) return 'Variazione non disponibile';
    return `${signedPercent(row.visitsDeltaPct)} di visite rispetto al ${row.prevYear}`;
  }
}
