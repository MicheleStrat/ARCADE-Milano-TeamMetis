import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { API } from './auth.interceptor';
import { Notice, PortalProfile, SessionStore, SessionUser, exhibitorUser, staffUser } from './session.store';
import { TabSync } from './tab-sync';

const LOGOUT_TIMEOUT_MS = 10_000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStore);
  private readonly tabs = inject(TabSync);
  private sendingToken: string | null = null;
  private successNotice: Notice = 'logged-out';
  private readonly inFlight = signal(false);

  /** Vero mentre una richiesta di logout aspetta risposta. */
  readonly sending = this.inFlight.asReadonly();

  /** Accesso di prova degli espositori: esiste solo se il backend gira con il profilo dev. */
  async login(exhibitorId: number): Promise<boolean> {
    const opened = await this.openSession(
      { username: 'portale', roles: ['EXHIBITOR'], exhibitorId }, exhibitorUser(exhibitorId));
    if (!opened) return false;
    try {
      this.session.profile.set(await firstValueFrom(this.http.get<PortalProfile>(`${API}/portal/me`)));
      return true;
    } catch (error) {
      const notFound = error instanceof HttpErrorResponse && error.status === 404;
      await this.logout(notFound ? 'not-found' : 'login-failed');
      return false;
    }
  }

  /** Accesso di prova dello staff. Il prefisso `staff-` evita nomi uguali a quelli degli espositori. */
  async loginStaff(operator: string): Promise<boolean> {
    const user = staffUser(operator);
    if (!(await this.openSession({ username: user.name, roles: ['OPS'] }, user))) return false;
    try {
      const me = await firstValueFrom(this.http.get<{ roles: string[] }>(`${API}/me`));
      if (me.roles.includes('OPS')) return true;
      await this.logout('forbidden');
    } catch {
      await this.logout('login-failed');
    }
    return false;
  }

  private async openSession(body: object, user: SessionUser): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.http.post<{ accessToken: string; expiresInSeconds?: number }>(`${API}/dev/token`, body));
      this.session.start(response.accessToken, user, response.expiresInSeconds);
      return true;
    } catch {
      this.session.lastArea = user.area;
      this.session.notice.set('login-failed');
      return false;
    }
  }

  async logout(successNotice: Notice = 'logged-out'): Promise<void> {
    if (this.session.status() !== 'authenticated') return;
    // Token già scaduto: la sessione è finita sul server e le altre non vanno toccate.
    if (this.session.isExpired()) {
      this.session.clear('expired');
      return;
    }
    this.successNotice = successNotice;
    this.inFlight.set(true);
    this.session.lock();
    await this.send();
  }

  async retryLogout(): Promise<void> {
    if (this.session.status() === 'logout-pending') await this.send();
  }

  private async send(): Promise<void> {
    const token = this.session.token;
    if (this.sendingToken === token) return;
    this.sendingToken = token;
    this.inFlight.set(true);
    try {
      await firstValueFrom(this.http.post(`${API}/auth/logout`, null).pipe(timeout(LOGOUT_TIMEOUT_MS)));
      if (this.session.token !== token) return; // risposta di una sessione vecchia
      const user = this.session.user!.name;
      this.session.clear(this.successNotice);
      this.tabs.announceLogout(user);
    } catch (error) {
      if (this.session.token !== token) return;
      if (error instanceof HttpErrorResponse && error.status === 401) this.session.clear('ended');
      // altrimenti resta "logout non confermato"
    } finally {
      if (this.sendingToken === token) {
        this.sendingToken = null;
        this.inFlight.set(false);
      }
    }
  }
}
