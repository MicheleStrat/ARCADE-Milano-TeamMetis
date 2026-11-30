import { signal } from '@angular/core';
import { DEMO_HALL_ENTRIES, DEMO_PAVILIONS, DEMO_STANDS } from './demo-day';
import { Feed, OpsSnapshot, OpsSource } from './ops-source';

/** Per i test: la giornata di prova fermata al passo voluto. */
export function fakeSource() {
  const at = (step: number): OpsSnapshot => ({
    step,
    pavilions: DEMO_PAVILIONS.map((p) => ({ ...p, entries: p.entries.slice(0, step) })),
    hallEntries: DEMO_HALL_ENTRIES.slice(0, step),
    stands: DEMO_STANDS.map((s) => ({ code: s.code, visits: s.visits.slice(0, step) })),
  });
  const idle: Feed = { paused: false, finished: false, missed: 0 };
  const snapshot = signal(at(0));
  const feed = signal(idle);
  const source: OpsSource = { demo: true, snapshot, feed };
  return {
    source,
    set(step: number, changes: Partial<Feed> = {}) {
      snapshot.set(at(step));
      feed.set({ ...idle, ...changes });
    },
  };
}
