import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Notice, SessionStore } from './session.store';

export function parseExhibitorId(text: string): number | null {
  const value = text.trim();
  return /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null;
}

const MESSAGES: Record<NonNullable<Notice>, string> = {
  'logged-out': 'Sei uscito. Le tue sessioni sono state chiuse.',
  ended: 'Sessione terminata. Accedi di nuovo.',
  'not-found': 'Espositore non trovato.',
  'login-failed': 'Accesso non riuscito. Controlla che il backend sia avviato con il profilo dev.',
};

@Component({
  selector: 'app-login-page',
  template: `
    <main class="center">
      <form class="panel login" (submit)="submit($event, field.value)">
        <h1>Portale espositori</h1>
        <p class="warning"><strong>Accesso di prova.</strong> Non chiede una password: serve solo per lo sviluppo.</p>
        @if (session.notice(); as notice) {
          <p role="status">{{ messages[notice] }}</p>
        }
        <label for="exhibitor">ID dell’espositore di test</label>
        <input #field id="exhibitor" inputmode="numeric" autocomplete="off" />
        @if (invalid()) {
          <p role="alert">Inserisci un numero intero maggiore di zero.</p>
        }
        <button class="primary" type="submit" [disabled]="busy()">Entra</button>
      </form>
    </main>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly session = inject(SessionStore);
  readonly messages = MESSAGES;
  readonly busy = signal(false);
  readonly invalid = signal(false);

  async submit(event: Event, text: string): Promise<void> {
    event.preventDefault();
    const id = parseExhibitorId(text);
    this.invalid.set(id === null);
    if (id === null || this.busy()) return;
    this.busy.set(true);
    const entered = await this.auth.login(id);
    this.busy.set(false);
    if (entered) await this.router.navigateByUrl('/riepilogo');
  }
}
