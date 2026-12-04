import { Component, effect, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { loginPath } from './auth/areas';
import { ExpiryWatcher } from './auth/expiry';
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
    <!-- Sotto la finestra di uscita non si può né cliccare né arrivare con la tastiera. -->
    <div [attr.inert]="session.status() === 'logout-pending' ? '' : null">
      <router-outlet />
    </div>
  `,
})
export class App {
  readonly session = inject(SessionStore);

  constructor() {
    const router = inject(Router);
    const watcher = inject(InactivityWatcher);
    const expiry = inject(ExpiryWatcher);
    let wasAuthenticated = false;
    effect(() => {
      const status = this.session.status();
      if (status === 'anonymous') expiry.stop();
      else expiry.start();
      if (status === 'authenticated') {
        watcher.start();
        wasAuthenticated = true;
      } else {
        watcher.stop();
        if (status === 'anonymous' && wasAuthenticated) {
          wasAuthenticated = false;
          void router.navigateByUrl(loginPath(this.session.lastArea));
        }
      }
    });
  }
}
