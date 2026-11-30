import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

export type SessionStatus = 'anonymous' | 'authenticated' | 'logout-pending';
export type Notice = 'logged-out' | 'ended' | 'expired' | 'not-found' | 'forbidden' | 'login-failed' | null;
export type Area = 'exhibitor' | 'staff';

/** `name` è il `sub` del token: identifica l'utente anche tra le schede. */
export interface SessionUser {
  area: Area;
  name: string;
}

export const exhibitorUser = (id: number): SessionUser => ({ area: 'exhibitor', name: `espositore-${id}` });
export const staffUser = (operator: string): SessionUser => ({ area: 'staff', name: `staff-${operator}` });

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
  #user: SessionUser | null = null;
  readonly #status = signal<SessionStatus>('anonymous');
  readonly #expiresAt = signal<number | null>(null);
  readonly #ended = new Subject<void>();

  readonly status = this.#status.asReadonly();
  readonly expiresAt = this.#expiresAt.asReadonly();
  readonly profile = signal<PortalProfile | null>(null);
  readonly notice = signal<Notice>(null);
  readonly ended$ = this.#ended.asObservable();
  /** Area dell'ultima sessione: serve per tornare all'accesso giusto. */
  lastArea: Area = 'exhibitor';

  get token(): string | null {
    return this.#token;
  }

  get user(): SessionUser | null {
    return this.#user;
  }

  start(token: string, user: SessionUser, expiresInSeconds = 3600): void {
    this.#token = token;
    this.#user = user;
    this.lastArea = user.area;
    this.#expiresAt.set(Date.now() + expiresInSeconds * 1000);
    this.notice.set(null);
    this.#status.set('authenticated');
  }

  /** Usa l'ora, non i timer: vale anche dopo la sospensione del computer. */
  isExpired(): boolean {
    const expiresAt = this.#expiresAt();
    return expiresAt !== null && Date.now() >= expiresAt;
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
    this.#user = null;
    this.#expiresAt.set(null);
    this.profile.set(null);
    this.notice.set(notice);
    this.#status.set('anonymous');
    this.#ended.next();
  }
}
