import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-public-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="chrome topbar">
      <strong>ARCADE Milano · Espositori</strong>
      <nav class="pills" aria-label="Sezioni">
        <a routerLink="/espositori" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page">Presentazione</a>
        <a routerLink="/espositori/stand" routerLinkActive="active" ariaCurrentWhenActive="page">Stand</a>
      </nav>
      <a routerLink="/accesso">Sei già espositore? Accedi</a>
    </header>
    <main class="content"><router-outlet /></main>
  `,
})
export class PublicShell {}
