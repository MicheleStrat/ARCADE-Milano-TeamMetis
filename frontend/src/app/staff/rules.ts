export const STEP_MINUTES = 15;
export const DAY_STEPS = 34; // 09:00–17:30
export const DWELL_OPTIONS = Array.from({ length: 24 }, (_, i) => (i + 1) * STEP_MINUTES);
export const MAX_CAPACITY = 100_000;
const MISSED_BEFORE_STALE = 3;

export type Trend = 'up' | 'down' | 'stable' | null;
export type DataStatus = 'waiting' | 'current' | 'paused' | 'stale' | 'finished';

/** Presenza STIMATA a ogni passo: persone entrate negli ultimi `dwellMinutes`. */
export function presenceSeries(entries: number[], dwellMinutes: number): number[] {
  const window = dwellMinutes / STEP_MINUTES;
  return entries.map((_, i) => entries.slice(Math.max(0, i - window + 1), i + 1).reduce((a, b) => a + b, 0));
}

export const fillPercent = (presence: number, capacity: number) => Math.floor((presence * 100) / capacity);

/** Dal 90% compreso, con soli numeri interi. */
export const isOverThreshold = (presence: number, capacity: number) => presence * 10 >= capacity * 9;

/** Confronto con 30 minuti prima: cambia se la differenza è almeno 5 punti di capienza. */
export function trendOf(series: number[], capacity: number): Trend {
  if (series.length < 3) return null;
  const delta = series[series.length - 1] - series[series.length - 3];
  if (Math.abs(delta) * 100 < capacity * 5) return 'stable';
  return delta > 0 ? 'up' : 'down';
}

/** `step` è il numero del passo, da 1. A parità di valore vince il primo. */
export function peakOf(series: number[]): { value: number; step: number } | null {
  if (!series.length) return null;
  const value = Math.max(...series);
  return { value, step: series.indexOf(value) + 1 };
}

export function stepTime(step: number): string {
  const minutes = 9 * 60 + step * STEP_MINUTES;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function parseCapacity(text: string): number | null {
  const value = text.trim();
  if (!/^[1-9]\d{0,5}$/.test(value)) return null;
  return Number(value) <= MAX_CAPACITY ? Number(value) : null;
}

export function dataStatus(feed: { step: number; finished: boolean; paused: boolean; missed: number }): DataStatus {
  if (feed.finished) return 'finished';
  if (feed.missed >= MISSED_BEFORE_STALE) return 'stale';
  if (feed.paused) return 'paused';
  return feed.step === 0 ? 'waiting' : 'current';
}
