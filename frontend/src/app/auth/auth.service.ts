import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { API } from './auth.interceptor';
import { Notice, PortalProfile, SessionStore } from './session.store';
import { TabSync } from './tab-sync';

const LOGOUT_TIMEOUT_MS = 10_000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStore);
  private readonly tabs = inject(TabSync);
  private sendingToken: string | null = null;
  private successNotice: Notice = 'logged-out';

  /** Accesso di prova: esiste solo se il backend gira con il profilo dev. */
  async login(exhibitorId: number): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.http.post<{ accessToken: string }>(`${API}/dev/token`, {
          username: 'portale',
          roles: ['EXHIBITOR'],
          exhibitorId,
        }),
      );
      this.session.start(response.accessToken, exhibitorId);
    } catch {
      this.session.notice.set('login-failed');
      return false;
    }
    try {
      this.session.profile.set(await firstValueFrom(this.http.get<PortalProfile>(`${API}/portal/me`)));
      return true;
    } catch (error) {
      const notFound = error instanceof HttpErrorResponse && error.status === 404;
      await this.logout(notFound ? 'not-found' : 'login-failed');
      return false;
    }
  }

  async logout(successNotice: Notice = 'logged-out'): Promise<void> {
    if (this.session.status() !== 'authenticated') return;
    this.successNotice = successNotice;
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
    try {
      await firstValueFrom(this.http.post(`${API}/auth/logout`, null).pipe(timeout(LOGOUT_TIMEOUT_MS)));
      if (this.session.token !== token) return; // risposta di una sessione vecchia
      const exhibitorId = this.session.exhibitorId!;
      this.session.clear(this.successNotice);
      this.tabs.announceLogout(exhibitorId);
    } catch (error) {
      if (this.session.token !== token) return;
      if (error instanceof HttpErrorResponse && error.status === 401) this.session.clear('ended');
      // altrimenti resta "logout non confermato"
    } finally {
      if (this.sendingToken === token) this.sendingToken = null;
    }
  }
}
