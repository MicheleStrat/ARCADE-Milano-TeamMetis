import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { homePath } from './areas';
import { AuthService } from './auth.service';
import { NOTICE_MESSAGES } from './messages';
import { SessionStore } from './session.store';

import { focusField } from '../shared/focus';

export function parseExhibitorId(text: string): number | null {
  const value = text.trim();
  return /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null;
}

@Component({
  selector: 'app-login-page',
  template: `
    <main class="center">
      <form class="panel login" (submit)="submit($event, field.value)">
        <h1>Portale espositori</h1>
        <p class="warning"><strong>Accesso di prova.</strong> Non chiede una password: serve solo per lo sviluppo.</p>
        <div role="status">
          @if (session.notice(); as notice) { <p class="notice">{{ messages[notice] }}</p> }
        </div>
        <label for="exhibitor">ID dell’espositore di test</label>
        <input #field id="exhibitor" inputmode="numeric" autocomplete="off" enterkeyhint="go" autofocus
          [attr.aria-invalid]="invalid()" [attr.aria-describedby]="invalid() ? 'exhibitor-error' : null"
          (input)="invalid.set(false)" />
        @if (invalid()) {
          <p class="error" id="exhibitor-error" role="alert"><span aria-hidden="true">⚠</span> Inserisci un numero intero maggiore di zero.</p>
        }
        <button class="primary" type="submit" [attr.aria-busy]="busy()" [disabled]="busy()">
          {{ busy() ? 'Accesso in corso…' : 'Entra' }}
        </button>
        <a routerLink="/staff/accesso">Accesso staff</a>
        <a routerLink="/espositori">Non sei ancora espositore? Guarda gli stand</a>
      </form>
    </main>
  `,
  imports: [RouterLink],
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly session = inject(SessionStore);
  readonly messages = NOTICE_MESSAGES;
  readonly busy = signal(false);
  readonly invalid = signal(false);

  async submit(event: Event, text: string): Promise<void> {
    event.preventDefault();
    const id = parseExhibitorId(text);
    this.invalid.set(id === null);
    if (id === null) return focusField(event);
    if (this.busy()) return;
    this.session.notice.set(null);
    this.busy.set(true);
    const entered = await this.auth.login(id);
    this.busy.set(false);
    if (entered) await this.router.navigateByUrl(homePath('exhibitor'));
  }
}
