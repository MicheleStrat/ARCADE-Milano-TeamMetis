import { OpsSnapshot, PavilionCode } from './ops-source';
import { Trend, fillPercent, isOverThreshold, peakOf, presenceSeries, trendOf } from './rules';

export interface PavilionView {
  code: PavilionCode;
  name: string;
  capacity: number;
  /** Null finché non ci sono dati. */
  presence: number | null;
  percent: number | null;
  over: boolean;
  trend: Trend;
  series: number[];
  peak: { value: number; step: number } | null;
  entriesTotal: number | null;
}

export function pavilionViews(
  snapshot: OpsSnapshot, capacities: Record<PavilionCode, number>, dwell: number,
): PavilionView[] {
  return snapshot.pavilions.map(({ code, name, entries }) => {
    const capacity = capacities[code];
    const series = presenceSeries(entries, dwell);
    const presence = series.length ? series[series.length - 1] : null;
    return {
      code, name, capacity, series, presence,
      percent: presence === null ? null : fillPercent(presence, capacity),
      over: presence !== null && isOverThreshold(presence, capacity),
      trend: trendOf(series, capacity),
      peak: peakOf(series),
      entriesTotal: entries.length ? entries.reduce((a, b) => a + b, 0) : null,
    };
  });
}

export const alertsOf = (views: PavilionView[]) =>
  views.filter((v) => v.over).sort((a, b) => b.presence! / b.capacity - a.presence! / a.capacity);
