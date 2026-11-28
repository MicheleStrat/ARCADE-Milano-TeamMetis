import { Injectable, InjectionToken, inject } from '@angular/core';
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

/** Avvisa le altre schede di un logout confermato. Il token non viene mai trasmesso. */
@Injectable({ providedIn: 'root' })
export class TabSync {
  private readonly session = inject(SessionStore);
  private readonly channel = inject(CHANNEL_FACTORY)();

  constructor() {
    this.channel.onmessage = ({ data }) => {
      const message = data as { type?: string; exhibitorId?: number };
      if (message?.type === 'logout' && message.exhibitorId === this.session.exhibitorId) {
        this.session.clear('ended');
      }
    };
  }

  announceLogout(exhibitorId: number): void {
    this.channel.postMessage({ type: 'logout', exhibitorId });
  }
}
