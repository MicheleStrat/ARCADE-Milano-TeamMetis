import { PortalVisit } from './models';

export const yearsDesc = (rows: { editionYear: number }[]) =>
  [...new Set(rows.map((r) => r.editionYear))].sort((a, b) => b - a);

export const totalVisits = (rows: PortalVisit[]) => rows.reduce((sum, r) => sum + r.visits, 0);

export function byDayHour(rows: PortalVisit[]) {
  const totals = new Map<string, { date: string; hour: number; visits: number }>();
  for (const r of rows) {
    const key = `${r.visitDate} ${r.visitHour}`;
    const entry = totals.get(key) ?? { date: r.visitDate, hour: r.visitHour, visits: 0 };
    entry.visits += r.visits;
    totals.set(key, entry);
  }
  return [...totals.values()].sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour);
}

export function byStand(rows: PortalVisit[]) {
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.standCode, (totals.get(r.standCode) ?? 0) + r.visits);
  return [...totals]
    .map(([standCode, visits]) => ({ standCode, visits }))
    .sort((a, b) => b.visits - a.visits || a.standCode.localeCompare(b.standCode));
}
