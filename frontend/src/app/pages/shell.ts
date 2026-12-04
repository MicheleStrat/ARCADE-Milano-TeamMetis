import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { SessionStore } from '../auth/session.store';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (session.status() === 'authenticated') {
      <header class="chrome topbar">
        <strong>{{ session.profile()?.legalName }}</strong>
        <nav class="pills" aria-label="Sezioni">
          <a routerLink="/home" routerLinkActive="active" ariaCurrentWhenActive="page">Home</a>
          <a routerLink="/riepilogo" routerLinkActive="active" ariaCurrentWhenActive="page">Riepilogo</a>
          <a routerLink="/visite" routerLinkActive="active" ariaCurrentWhenActive="page">Visite</a>
          <a routerLink="/contratto" routerLinkActive="active" ariaCurrentWhenActive="page">Contratto</a>
        </nav>
        <button type="button" (click)="auth.logout()">Esci</button>
      </header>
      <main class="content"><router-outlet /></main>
    }
  `,
})
export class Shell {
  readonly auth = inject(AuthService);
  readonly session = inject(SessionStore);
}
