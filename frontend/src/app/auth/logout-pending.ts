import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { AuthService } from './auth.service';

/**
 * Copre tutta la finestra mentre si esce. Finché la prima richiesta è in corso non è un problema: lo
 * diventa solo se il server non conferma.
 */
@Component({
  selector: 'app-logout-pending',
  template: `
    <main class="overlay center">
      @if (auth.sending() && !retrying()) {
        <section class="panel login leaving" role="status">
          <h1>Uscita in corso…</h1>
          <p>I tuoi dati sono già nascosti.</p>
        </section>
      } @else {
        <section class="panel login" role="alertdialog" aria-labelledby="logout-title"
          aria-describedby="logout-text">
          <h1 id="logout-title">Logout non confermato</h1>
          <div id="logout-text">
            <p>I tuoi dati sono nascosti, ma il server non ha ancora confermato la chiusura della sessione.</p>
            <p>Se chiudi la pagina adesso, la sessione può restare aperta fino alla scadenza.</p>
          </div>
          <p role="status" class="hint">
            {{ stillFailing() ? 'Ancora nessuna conferma. Controlla la connessione e riprova.' : '' }}
          </p>
          <button #again class="primary" type="button" [attr.aria-busy]="retrying()"
            [attr.aria-disabled]="retrying()" (click)="retry()">{{ retrying() ? 'Nuovo tentativo…' : 'Riprova' }}</button>
        </section>
      }
    </main>
  `,
})
export class LogoutPending {
  readonly auth = inject(AuthService);
  readonly retrying = signal(false);
  readonly stillFailing = signal(false);
  private readonly again = viewChild<ElementRef<HTMLButtonElement>>('again');

  constructor() {
    // La finestra copre tutto: il fuoco va sull'unica cosa che si può fare.
    effect(() => this.again()?.nativeElement.focus());
  }

  async retry(): Promise<void> {
    if (this.retrying()) return;
    this.retrying.set(true);
    this.stillFailing.set(false);
    await this.auth.retryLogout();
    this.retrying.set(false);
    // Se il logout riesce questo riquadro sparisce: restare qui vuol dire che è fallito.
    this.stillFailing.set(true);
  }
}
