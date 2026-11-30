import { Component, effect, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { InactivityWatcher } from './auth/inactivity';
import { LogoutPending } from './auth/logout-pending';
import { SessionStore } from './auth/session.store';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, LogoutPending],
  template: `
    @if (session.status() === 'logout-pending') {
      <app-logout-pending />
    }
    <router-outlet />
  `,
})
export class App {
  readonly session = inject(SessionStore);

  constructor() {
    const router = inject(Router);
    const watcher = inject(InactivityWatcher);
    let wasAuthenticated = false;
    effect(() => {
      const status = this.session.status();
      if (status === 'authenticated') {
        watcher.start();
        wasAuthenticated = true;
      } else {
        watcher.stop();
        if (status === 'anonymous' && wasAuthenticated) {
          wasAuthenticated = false;
          void router.navigateByUrl('/accesso');
        }
      }
    });
  }
}
