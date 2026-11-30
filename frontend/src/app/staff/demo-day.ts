import { DAY_STEPS } from './rules';
import { PavilionCode } from './ops-source';

// GIORNATA INVENTATA, per la demo: non descrive nessuna edizione reale.
export const DEMO_PAVILIONS: { code: PavilionCode; name: string; entries: number[] }[] = [
  { code: 'P1', name: 'Padiglione 1', entries: [
    60, 90, 110, 120, 130, 140, 150, 150, 160, 160, 150, 140, 130, 120, 120, 130, 140,
    150, 160, 160, 150, 140, 130, 120, 110, 100, 90, 80, 70, 60, 50, 40, 30, 20] },
  { code: 'P2', name: 'Padiglione 2', entries: [
    40, 60, 80, 90, 100, 110, 120, 130, 140, 150, 165, 175, 170, 150, 130, 110, 95,
    85, 80, 85, 90, 95, 95, 90, 85, 80, 70, 60, 55, 50, 40, 30, 20, 10] },
  { code: 'P3', name: 'Padiglione 3', entries: [
    20, 30, 40, 50, 55, 60, 65, 70, 70, 65, 60, 55, 50, 50, 55, 60, 65,
    70, 70, 65, 60, 55, 50, 45, 40, 40, 35, 30, 30, 25, 20, 15, 10, 5] },
];

export const DEMO_HALL_ENTRIES = [
  90, 130, 170, 190, 200, 210, 220, 230, 240, 235, 225, 210, 190, 170, 160, 155, 150,
  150, 155, 160, 150, 140, 130, 115, 100, 90, 80, 65, 55, 45, 35, 25, 15, 10];

export const DEMO_STANDS = [32, 26, 21, 17, 12, 8].map((base, stand) => ({
  code: `DEMO-0${stand + 1}`,
  visits: Array.from({ length: DAY_STEPS }, (_, step) => base + ((step * 7 + stand * 3) % 9)),
}));
