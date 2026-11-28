import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API } from './auth.interceptor';
import { AuthService } from './auth.service';

export const IDLE_LIMIT_MS = 15 * 60_000;
const PING_EVERY_MS = 60_000;
const CHECK_EVERY_MS = 5_000;
const EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel'];

/**
 * Logout dopo 15 minuti senza attività. Se l'utente è attivo manda GET /me, al massimo una volta al minuto,
 * perché il server non consideri inattivo chi sta leggendo.
 */
@Injectable({ providedIn: 'root' })
export class InactivityWatcher {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private timer: ReturnType<typeof setInterval> | undefined;
  private lastActivity = 0;
  private lastPing = 0;
  private activeSincePing = false;

  private readonly onActivity = () => {
    // Prima il controllo: dopo una sospensione un movimento non deve riattivare la sessione.
    if (this.expired()) {
      void this.auth.logout();
      return;
    }
    this.lastActivity = Date.now();
    this.activeSincePing = true;
  };

  start(): void {
    this.stop();
    this.lastActivity = this.lastPing = Date.now();
    this.activeSincePing = false;
    for (const name of EVENTS) document.addEventListener(name, this.onActivity, { passive: true });
    this.timer = setInterval(() => this.check(), CHECK_EVERY_MS);
  }

  stop(): void {
    clearInterval(this.timer);
    for (const name of EVENTS) document.removeEventListener(name, this.onActivity);
  }

  private expired(): boolean {
    return Date.now() - this.lastActivity >= IDLE_LIMIT_MS;
  }

  private check(): void {
    if (this.expired()) {
      void this.auth.logout();
    } else if (this.activeSincePing && Date.now() - this.lastPing >= PING_EVERY_MS) {
      this.activeSincePing = false;
      this.lastPing = Date.now();
      this.http.get(`${API}/me`).subscribe({ error: () => {} });
    }
  }
}
