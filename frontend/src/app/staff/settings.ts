import { Injectable, inject, signal } from '@angular/core';
import { SessionStore } from '../auth/session.store';
import { PavilionCode } from './ops-source';
import { DWELL_OPTIONS, parseCapacity } from './rules';

// Capienze di prova INVENTATE: quelle vere non sono ancora note.
const DEFAULT_CAPACITIES: Record<PavilionCode, number> = { P1: 1200, P2: 900, P3: 600 };
const DEFAULT_DWELL = 90;

/** Impostazioni di prova, solo in memoria. */
@Injectable({ providedIn: 'root' })
export class StaffSettings {
  readonly capacities = signal({ ...DEFAULT_CAPACITIES });
  readonly dwell = signal(DEFAULT_DWELL);

  constructor() {
    inject(SessionStore).ended$.subscribe(() => this.reset());
  }

  setCapacity(code: PavilionCode, text: string): boolean {
    const value = parseCapacity(text);
    if (value === null) return false;
    this.capacities.update((all) => ({ ...all, [code]: value }));
    return true;
  }

  setDwell(minutes: number): void {
    if (DWELL_OPTIONS.includes(minutes)) this.dwell.set(minutes);
  }

  reset(): void {
    this.capacities.set({ ...DEFAULT_CAPACITIES });
    this.dwell.set(DEFAULT_DWELL);
  }
}
