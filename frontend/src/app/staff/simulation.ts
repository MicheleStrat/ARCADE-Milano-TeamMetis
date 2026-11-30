import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionStore } from '../auth/session.store';
import { DEMO_HALL_ENTRIES, DEMO_PAVILIONS, DEMO_STANDS } from './demo-day';
import { Feed, OpsSnapshot, OpsSource } from './ops-source';
import { DAY_STEPS } from './rules';

export const TICK_MS = 3_000;

/** Giornata inventata che avanza di 15 minuti ogni 3 secondi. Si azzera alla fine della sessione. */
@Injectable({ providedIn: 'root' })
export class Simulation implements OpsSource {
  readonly demo = true;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly step = signal(0);
  private readonly paused = signal(false);
  private readonly missed = signal(0);
  readonly interrupted = signal(false);
  readonly running = signal(false);

  readonly snapshot = computed<OpsSnapshot>(() => {
    const step = this.step();
    return {
      step,
      pavilions: DEMO_PAVILIONS.map((p) => ({ ...p, entries: p.entries.slice(0, step) })),
      hallEntries: DEMO_HALL_ENTRIES.slice(0, step),
      stands: DEMO_STANDS.map((s) => ({ code: s.code, visits: s.visits.slice(0, step) })),
    };
  });

  readonly feed = computed<Feed>(() => ({
    paused: this.paused(),
    finished: this.step() >= DAY_STEPS,
    missed: this.missed(),
  }));

  constructor() {
    inject(SessionStore).ended$.subscribe(() => this.reset());
  }

  start(): void {
    if (this.running()) return;
    this.running.set(true);
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  togglePause(): void {
    this.paused.update((value) => !value);
  }

  /** Simula la sorgente che non risponde. */
  toggleInterrupt(): void {
    this.interrupted.update((value) => !value);
  }

  restart(): void {
    this.reset();
    this.start();
  }

  reset(): void {
    clearInterval(this.timer);
    this.running.set(false);
    this.step.set(0);
    this.paused.set(false);
    this.interrupted.set(false);
    this.missed.set(0);
  }

  private tick(): void {
    if (this.paused() || this.step() >= DAY_STEPS) return;
    if (this.interrupted()) {
      this.missed.update((n) => n + 1);
    } else {
      this.step.update((n) => n + 1);
      this.missed.set(0);
    }
  }
}
