import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

export type SessionStatus = 'anonymous' | 'authenticated' | 'logout-pending';
export type Notice = 'logged-out' | 'ended' | 'not-found' | 'login-failed' | null;

export interface PortalProfile {
  exhibitorId: number;
  exhibitorCode: string;
  legalName: string;
  categoryName: string;
}

/** Stato della sessione, solo in memoria: ricaricando la pagina si rifà l'accesso. */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  #token: string | null = null;
  readonly #status = signal<SessionStatus>('anonymous');
  readonly #ended = new Subject<void>();

  readonly status = this.#status.asReadonly();
  readonly profile = signal<PortalProfile | null>(null);
  readonly notice = signal<Notice>(null);
  readonly ended$ = this.#ended.asObservable();
  exhibitorId: number | null = null;

  get token(): string | null {
    return this.#token;
  }

  start(token: string, exhibitorId: number): void {
    this.#token = token;
    this.exhibitorId = exhibitorId;
    this.notice.set(null);
    this.#status.set('authenticated');
  }

  /** Logout in corso: i dati spariscono, il token resta solo per chiamare il logout. */
  lock(): void {
    this.#status.set('logout-pending');
    this.profile.set(null);
    this.#ended.next();
  }

  clear(notice: Notice): void {
    if (this.#status() === 'anonymous') return;
    this.#token = null;
    this.exhibitorId = null;
    this.profile.set(null);
    this.notice.set(notice);
    this.#status.set('anonymous');
    this.#ended.next();
  }
}
