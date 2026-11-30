import { Injectable, inject } from '@angular/core';
import { SessionStore } from './session.store';

const CHECK_EVERY_MS = 1_000;

/** Alla scadenza del token cancella token e dati, senza aspettare una richiesta. */
@Injectable({ providedIn: 'root' })
export class ExpiryWatcher {
  private readonly session = inject(SessionStore);
  private timer: ReturnType<typeof setInterval> | undefined;

  start(): void {
    this.stop();
    this.timer = setInterval(() => {
      if (this.session.isExpired()) this.session.clear('expired');
    }, CHECK_EVERY_MS);
  }

  stop(): void {
    clearInterval(this.timer);
  }
}
