import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { decimal, money } from '../format/format';
import { StateBox } from '../shared/ui';
import { POSITIONS } from './catalog-filter';
import { PublicApi, StandRequest, loadCatalog } from './public-api';
import { validateRequest } from './request-rules';

const FIELDS = [
  { name: 'companyName', label: 'Ragione sociale', type: 'text', complete: 'organization' },
  { name: 'vatNumber', label: 'Partita IVA', type: 'text', complete: 'off' },
  { name: 'city', label: 'Città', type: 'text', complete: 'address-level2' },
  { name: 'contactName', label: 'Referente', type: 'text', complete: 'name' },
  { name: 'email', label: 'Email', type: 'email', complete: 'email' },
];

@Component({
  selector: 'app-request-page',
  imports: [RouterLink, StateBox],
  template: `
    <h1>Richiesta dello stand {{ code }}</h1>
    @if (requestNumber(); as number) {
      <section class="panel" role="status">
        <h2>Richiesta inviata</h2>
        <p>Il numero della tua richiesta è</p>
        <p class="big">{{ number }}</p>
        <p>La richiesta non blocca lo stand e non è un contratto: il commerciale la deve valutare.</p>
        <a routerLink="/espositori/stand">Torna agli stand</a>
      </section>
    } @else if (data.state().kind !== 'ready') {
      <app-state-box [kind]="data.state().kind === 'error' ? 'error' : 'loading'" (retry)="data.reload()" />
    } @else if (stand(); as s) {
      <section class="panel">
        <p><strong>{{ s.standCode }}</strong> · padiglione {{ s.pavilionCode }} · {{ decimal(s.sqm) }} m² ·
          {{ positions[s.positionType] }}</p>
        <p>Prezzo indicativo: <strong>{{ s.indicativePrice === null ? 'su richiesta' : money(s.indicativePrice) }}</strong>
          (da confermare, IVA esclusa)</p>
      </section>
      <form class="panel form" novalidate (submit)="submit($event)" (input)="recheck($event)">
        @for (f of fields; track f.name) {
          <label>{{ f.label }}
            <input [name]="f.name" [type]="f.type" [attr.autocomplete]="f.complete"
              [attr.aria-invalid]="!!errors()[f.name]" />
            @if (errors()[f.name]; as message) { <span class="error">{{ message }}</span> }
          </label>
        }
        <label>Categoria
          <select name="categoryId" [attr.aria-invalid]="!!errors()['categoryId']">
            <option value="">Scegli…</option>
            @for (c of categories(); track c.categoryId) { <option [value]="c.categoryId">{{ c.name }}</option> }
          </select>
          @if (errors()['categoryId']; as message) { <span class="error">{{ message }}</span> }
        </label>
        <p class="warning">Informativa privacy: testo segnaposto, non ancora redatto. Usare solo dati inventati.</p>
        <label class="check">
          <input name="privacyAccepted" type="checkbox" [attr.aria-invalid]="!!errors()['privacyAccepted']" />
          Ho letto l’informativa
        </label>
        @if (errors()['privacyAccepted']; as message) { <span class="error">{{ message }}</span> }
        <div role="alert">
          @switch (failure()) {
            @case ('taken') {
              <p class="error">Lo stand non è più disponibile.
                <a routerLink="/espositori/stand">Scegline un altro</a></p>
            }
            @case ('network') { <p class="error">Invio non riuscito. Riprova tra poco.</p> }
          }
        </div>
        <button class="primary" type="submit" [attr.aria-busy]="busy()" [disabled]="busy()">
          {{ busy() ? 'Invio in corso…' : 'Invia richiesta' }}
        </button>
      </form>
    } @else {
      <section class="panel">
        <p>Questo stand non è disponibile.</p>
        <a routerLink="/espositori/stand">Torna agli stand</a>
      </section>
    }
  `,
})
export class RequestPage {
  private readonly api = inject(PublicApi);
  readonly code = inject(ActivatedRoute).snapshot.paramMap.get('codice') ?? '';
  readonly data = loadCatalog();
  readonly fields = FIELDS;
  readonly positions = POSITIONS;
  readonly money = money;
  readonly decimal = decimal;
  readonly busy = signal(false);
  readonly errors = signal<Record<string, string>>({});
  readonly failure = signal<'taken' | 'network' | null>(null);
  readonly requestNumber = signal<string | null>(null);

  private readonly catalog = computed(() => {
    const state = this.data.state();
    return state.kind === 'ready' ? state.catalog : null;
  });
  readonly categories = computed(() => this.catalog()?.categories ?? []);
  readonly stand = computed(() => this.catalog()?.stands.find((s) => s.standCode === this.code));

  /** Mentre si corregge un campo segnato, il suo messaggio si aggiorna subito. Gli altri non cambiano. */
  recheck(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!this.errors()[input.name]) return;
    const now = validateRequest(this.read(input.form!))[input.name];
    this.errors.update(({ [input.name]: _old, ...others }) => (now ? { ...others, [input.name]: now } : others));
  }

  private read(form: HTMLFormElement): StandRequest {
    const field = (name: string) => form.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
    const text = (name: string) => field(name).value.trim();
    return {
      standCode: this.code,
      companyName: text('companyName'),
      vatNumber: text('vatNumber'),
      categoryId: text('categoryId') ? Number(text('categoryId')) : null,
      city: text('city'),
      contactName: text('contactName'),
      email: text('email'),
      privacyAccepted: field('privacyAccepted').checked,
    };
  }

  submit(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    const form = event.target as HTMLFormElement;
    const request = this.read(form);
    const errors = validateRequest(request);
    this.errors.set(errors);
    this.failure.set(null);
    const first = Object.keys(errors)[0];
    if (first) {
      form.querySelector<HTMLInputElement>(`[name="${first}"]`)!.focus();
      return;
    }
    this.busy.set(true);
    this.api.send(request).subscribe({
      next: (answer) => {
        this.busy.set(false);
        this.requestNumber.set(answer.requestNumber);
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        const fieldErrors: { field: string; message: string }[] = error.error?.errors ?? [];
        if (error.status === 422 && error.error?.code === 'STAND_NOT_SELLABLE') this.failure.set('taken');
        else if (error.status === 422 && fieldErrors.length) {
          this.errors.set(Object.fromEntries(fieldErrors.map((e) => [e.field, e.message])));
        } else this.failure.set('network');
      },
    });
  }
}
