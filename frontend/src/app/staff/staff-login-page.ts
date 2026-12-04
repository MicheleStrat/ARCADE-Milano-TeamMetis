import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { homePath } from '../auth/areas';
import { AuthService } from '../auth/auth.service';
import { NOTICE_MESSAGES } from '../auth/messages';
import { SessionStore } from '../auth/session.store';
import { focusField } from '../shared/focus';

export function parseOperatorName(text: string): string | null {
  const value = text.trim();
  return /^[a-z0-9.-]{3,30}$/.test(value) ? value : null;
}

@Component({
  selector: 'app-staff-login-page',
  imports: [RouterLink],
  template: `
    <main class="center">
      <form class="panel login" (submit)="submit($event, field.value)">
        <h1>Dashboard staff</h1>
        <p class="warning"><strong>Accesso di prova.</strong> Non chiede una password: serve solo per lo sviluppo.</p>
        <div role="status">
          @if (session.notice(); as notice) { <p class="notice">{{ messages[notice] }}</p> }
        </div>
        <label for="operator">Nome dell’operatore</label>
        <input #field id="operator" autocomplete="off" autocapitalize="none" spellcheck="false"
          enterkeyhint="go" autofocus [attr.aria-invalid]="invalid()"
          [attr.aria-describedby]="invalid() ? 'operator-error operator-hint' : 'operator-hint'"
          (input)="invalid.set(false)" />
        <p class="hint" id="operator-hint">Ogni persona usa un nome diverso.</p>
        @if (invalid()) {
          <p class="error" id="operator-error" role="alert"><span aria-hidden="true">⚠</span> Usa da 3 a 30 caratteri: lettere minuscole, numeri, punto o trattino.</p>
        }
        <button class="primary" type="submit" [attr.aria-busy]="busy()" [disabled]="busy()">
          {{ busy() ? 'Accesso in corso…' : 'Entra' }}
        </button>
        <a routerLink="/accesso">Accesso espositori</a>
      </form>
    </main>
  `,
})
export class StaffLoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly session = inject(SessionStore);
  readonly messages = NOTICE_MESSAGES;
  readonly busy = signal(false);
  readonly invalid = signal(false);

  async submit(event: Event, text: string): Promise<void> {
    event.preventDefault();
    const name = parseOperatorName(text);
    this.invalid.set(name === null);
    if (name === null) return focusField(event);
    if (this.busy()) return;
    this.session.notice.set(null);
    this.busy.set(true);
    const entered = await this.auth.loginStaff(name);
    this.busy.set(false);
    if (entered) await this.router.navigateByUrl(homePath('staff'));
  }
}
