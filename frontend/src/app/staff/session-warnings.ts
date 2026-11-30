import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { InactivityWatcher } from '../auth/inactivity';
import { SessionStore } from '../auth/session.store';

export const EXPIRY_WARNING_MS = 5 * 60_000;

@Component({
  selector: 'app-session-warnings',
  template: `
    <div aria-live="assertive">
      @if (watcher.idleWarning()) {
        <p class="session-warning"><span aria-hidden="true">⚠</span>
          Tra un minuto esci per inattività: muovi il mouse per restare collegato.</p>
      }
      @if (endsAt(); as time) {
        <p class="session-warning"><span aria-hidden="true">⚠</span>
          La sessione termina alle {{ time }}: poi servirà rifare l’accesso.</p>
      }
    </div>
  `,
})
export class SessionWarnings implements OnDestroy {
  readonly watcher = inject(InactivityWatcher);
  private readonly session = inject(SessionStore);
  private readonly now = signal(Date.now());
  private readonly timer = setInterval(() => this.now.set(Date.now()), 1_000);

  readonly endsAt = computed(() => {
    const expiresAt = this.session.expiresAt();
    if (expiresAt === null || expiresAt - this.now() > EXPIRY_WARNING_MS) return null;
    return new Date(expiresAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  });

  ngOnDestroy(): void {
    clearInterval(this.timer);
  }
}
