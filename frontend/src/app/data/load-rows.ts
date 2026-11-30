import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, takeUntil } from 'rxjs';
import { SessionStore } from '../auth/session.store';
import { DataSource } from './sources';

export type LoadState<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; rows: T[] };

/** Da chiamare nel contesto di injection di un componente. */
export function loadRows<T>(source: DataSource<T>) {
  const session = inject(SessionStore);
  const destroyRef = inject(DestroyRef);
  const state = signal<LoadState<T>>({ kind: 'loading' });
  let running: Subscription | undefined;

  const reload = () => {
    running?.unsubscribe();
    state.set({ kind: 'loading' });
    if (session.status() !== 'authenticated') return;
    running = source
      .load()
      // Vale anche per le sorgenti demo, che non passano dall'interceptor.
      .pipe(takeUntil(session.ended$), takeUntilDestroyed(destroyRef))
      .subscribe({
        next: (rows) => state.set({ kind: 'ready', rows }),
        error: () => state.set({ kind: 'error' }),
      });
  };

  reload();
  return { state: state.asReadonly(), reload };
}
