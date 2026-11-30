import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { API } from './auth.interceptor';
import { AuthService } from './auth.service';
import { SessionStore } from './session.store';
import { TabSync } from './tab-sync';

export const IDLE_LIMIT_MS = 15 * 60_000;
export const IDLE_WARNING_MS = 14 * 60_000;
const PING_EVERY_MS = 60_000;
const CHECK_EVERY_MS = 5_000;
const ANNOUNCE_EVERY_MS = 5_000;
const EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel'];

/**
 * Logout dopo 15 minuti senza attività. L'attività è quella dell'utente in una qualunque delle sue schede:
 * il logout chiude tutte le sessioni, quindi una scheda dimenticata non deve chiudere quella in uso.
 * Se l'utente è attivo manda GET /me, al massimo una volta al minuto, perché il server non consideri
 * inattivo chi sta leggendo.
 */
@Injectable({ providedIn: 'root' })
export class InactivityWatcher {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStore);
  private readonly tabs = inject(TabSync);
  private timer: ReturnType<typeof setInterval> | undefined;
  private otherTabs: Subscription | undefined;
  private lastActivity = 0;
  private lastPing = 0;
  private lastAnnounce = 0;
  private activeSincePing = false;

  /** Vero nell'ultimo minuto prima dell'uscita per inattività. */
  readonly idleWarning = signal(false);

  private readonly onActivity = () => {
    // Prima il controllo: dopo una sospensione un movimento non deve riattivare la sessione.
    if (this.expired()) {
      void this.auth.logout();
      return;
    }
    this.markActive();
    const user = this.session.user;
    if (user && Date.now() - this.lastAnnounce >= ANNOUNCE_EVERY_MS) {
      this.lastAnnounce = Date.now();
      this.tabs.announceActivity(user.name);
    }
  };

  start(): void {
    this.stop();
    this.lastActivity = this.lastPing = Date.now();
    this.lastAnnounce = 0;
    this.activeSincePing = false;
    for (const name of EVENTS) document.addEventListener(name, this.onActivity, { passive: true });
    this.otherTabs = this.tabs.activity$.subscribe(() => {
      // Un avviso non riattiva una scheda già scaduta: se ne occupa check().
      if (!this.expired()) this.markActive();
    });
    this.timer = setInterval(() => this.check(), CHECK_EVERY_MS);
  }

  stop(): void {
    this.idleWarning.set(false);
    clearInterval(this.timer);
    this.otherTabs?.unsubscribe();
    for (const name of EVENTS) document.removeEventListener(name, this.onActivity);
  }

  private markActive(): void {
    this.lastActivity = Date.now();
    this.activeSincePing = true;
    if (this.idleWarning()) {
      // Chiudendo l'avviso si avvisa subito il server, senza aspettare il segnale periodico.
      this.idleWarning.set(false);
      this.ping();
    }
  }

  private ping(): void {
    this.activeSincePing = false;
    this.lastPing = Date.now();
    this.http.get(`${API}/me`).subscribe({ error: () => {} });
  }

  private expired(): boolean {
    return Date.now() - this.lastActivity >= IDLE_LIMIT_MS;
  }

  private check(): void {
    if (this.expired()) {
      void this.auth.logout();
      return;
    }
    this.idleWarning.set(Date.now() - this.lastActivity >= IDLE_WARNING_MS);
    if (this.activeSincePing && Date.now() - this.lastPing >= PING_EVERY_MS) this.ping();
  }
}
