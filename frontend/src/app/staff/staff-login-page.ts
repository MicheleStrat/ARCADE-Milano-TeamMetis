import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { homePath } from '../auth/areas';
import { AuthService } from '../auth/auth.service';
import { NOTICE_MESSAGES } from '../auth/messages';
import { SessionStore } from '../auth/session.store';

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
        @if (session.notice(); as notice) {
          <p role="status">{{ messages[notice] }}</p>
        }
        <label for="operator">Nome dell’operatore</label>
        <input #field id="operator" autocomplete="off" />
        <p class="hint">Ogni persona usa un nome diverso.</p>
        @if (invalid()) {
          <p role="alert">Usa da 3 a 30 caratteri: lettere minuscole, numeri, punto o trattino.</p>
        }
        <button class="primary" type="submit" [disabled]="busy()">Entra</button>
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
    if (name === null || this.busy()) return;
    this.busy.set(true);
    const entered = await this.auth.loginStaff(name);
    this.busy.set(false);
    if (entered) await this.router.navigateByUrl(homePath('staff'));
  }
}
