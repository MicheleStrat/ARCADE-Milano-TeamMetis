import { Injectable, InjectionToken, inject } from '@angular/core';
import { Subject } from 'rxjs';
import { SessionStore } from './session.store';

export interface ChannelLike {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(message: unknown): void;
  close(): void;
}

export const CHANNEL_FACTORY = new InjectionToken<() => ChannelLike>('canale tra schede', {
  providedIn: 'root',
  factory: () => () => new BroadcastChannel('arcade-portale-auth') as unknown as ChannelLike,
});

/** Avvisa le altre schede di un logout confermato e dell'attività dell'utente. Il token non viene mai trasmesso. */
@Injectable({ providedIn: 'root' })
export class TabSync {
  private readonly session = inject(SessionStore);
  private readonly channel = inject(CHANNEL_FACTORY)();
  private readonly activity = new Subject<void>();

  /** Attività dello stesso espositore in un'altra scheda. */
  readonly activity$ = this.activity.asObservable();

  constructor() {
    this.channel.onmessage = ({ data }) => {
      const message = data as { type?: string; exhibitorId?: number };
      if (message?.exhibitorId !== this.session.exhibitorId) return;
      if (message.type === 'logout') this.session.clear('ended');
      else if (message.type === 'activity') this.activity.next();
    };
  }

  announceLogout(exhibitorId: number): void {
    this.channel.postMessage({ type: 'logout', exhibitorId });
  }

  announceActivity(exhibitorId: number): void {
    this.channel.postMessage({ type: 'activity', exhibitorId });
  }
}
