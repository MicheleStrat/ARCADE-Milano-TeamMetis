import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { SessionStore } from '../auth/session.store';
import { AlertBand } from './alert-band';
import { DataStatusBar } from './data-status';
import { SessionWarnings } from './session-warnings';
import { Simulation } from './simulation';

@Component({
  selector: 'app-staff-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DataStatusBar, SessionWarnings, AlertBand],
  template: `
    @if (session.status() === 'authenticated') {
      <!-- Avvisi e stato dei dati restano in vista anche scorrendo la pagina. -->
      <div class="chrome">
        <header class="topbar">
          <strong>{{ operator() }}</strong>
          <nav class="pills" aria-label="Sezioni">
            <a routerLink="/staff/affollamento" routerLinkActive="active" ariaCurrentWhenActive="page">Affollamento</a>
            <a routerLink="/staff/ingressi" routerLinkActive="active" ariaCurrentWhenActive="page">Ingressi e andamento</a>
            <a routerLink="/staff/stand" routerLinkActive="active" ariaCurrentWhenActive="page">Stand</a>
          </nav>
          <button type="button" (click)="auth.logout()">Esci</button>
        </header>
        <div class="notices">
          <app-session-warnings />
          <app-data-status />
          <app-alert-band />
        </div>
      </div>
      <main class="content">
        <router-outlet />
        <section class="sim-controls" aria-labelledby="sim-title">
          <h2 id="sim-title">Comandi della simulazione</h2>
          <p class="hint">
            Servono solo per la demo: la giornata è inventata.
            @if (simulation.feed().finished) { È conclusa: si può solo ricominciare. }
          </p>
          <div>
            <button type="button" [disabled]="simulation.feed().finished" (click)="simulation.togglePause()">
              {{ simulation.feed().paused ? 'Riprendi' : 'Pausa' }}
            </button>
            <button type="button" (click)="simulation.restart()">Ricomincia</button>
            <button type="button" [disabled]="simulation.feed().finished" (click)="simulation.toggleInterrupt()">
              {{ simulation.interrupted() ? 'Riattiva aggiornamenti' : 'Interrompi aggiornamenti' }}
            </button>
          </div>
        </section>
      </main>
    }
  `,
})
export class StaffShell implements OnInit {
  readonly auth = inject(AuthService);
  readonly session = inject(SessionStore);
  readonly simulation = inject(Simulation);
  readonly operator = computed(() => (this.session.status() === 'authenticated' ? this.session.user?.name : ''));

  ngOnInit(): void {
    this.simulation.start();
  }
}
