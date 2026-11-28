import { Component, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-logout-pending',
  template: `
    <main class="center">
      <section class="panel login" role="alert">
        <h1>Logout non confermato</h1>
        <p>I tuoi dati sono nascosti, ma il server non ha ancora confermato la chiusura della sessione.</p>
        <p>Se chiudi la pagina adesso, la sessione può restare aperta fino alla scadenza.</p>
        <button class="primary" type="button" [disabled]="busy()" (click)="retry()">Riprova</button>
      </section>
    </main>
  `,
})
export class LogoutPending {
  private readonly auth = inject(AuthService);
  readonly busy = signal(false);

  async retry(): Promise<void> {
    this.busy.set(true);
    await this.auth.retryLogout();
    this.busy.set(false);
  }
}
