import { ContractStatus } from '../data/models';

export const DASH = '—';
type Value = number | null | undefined;

// Di suo l'italiano non separa le migliaia a quattro cifre: in colonna "9000" e "12.000" si leggono male.
const GROUPED = { useGrouping: true } as const;
const euro = new Intl.NumberFormat('it-IT', { ...GROUPED, style: 'currency', currency: 'EUR' });
const plain = new Intl.NumberFormat('it-IT', { ...GROUPED, maximumFractionDigits: 2 });
const signed = new Intl.NumberFormat('it-IT', { ...GROUPED, maximumFractionDigits: 2, signDisplay: 'exceptZero' });

const orDash = (value: Value, format: (n: number) => string) => (value == null ? DASH : format(value));

export const money = (value: Value) => orDash(value, (n) => euro.format(n));
export const decimal = (value: Value) => orDash(value, (n) => plain.format(n));
/** Per i campi già in percentuale (12.5 = +12,5%). */
export const signedPercent = (value: Value) => orDash(value, (n) => `${signed.format(n)}%`);
/** Per le frazioni, come discountPct (0.05 = 5%). */
export const ratioPercent = (value: Value) => orDash(value, (n) => `${plain.format(n * 100)}%`);

export function dateIt(value: string | null | undefined): string {
  return value ? value.split('-').reverse().join('/') : DASH;
}

export const hourText = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

/** Giorno locale in formato YYYY-MM-DD. */
export function isoDay(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function isOverdue(
  paidOn: string | null, dueOn: string | null, status: ContractStatus, today: string,
): boolean {
  return !paidOn && status !== 'CANCELLED' && !!dueOn && dueOn < today;
}

export function paymentStatus(
  paidOn: string | null, dueOn: string | null, status: ContractStatus, today: string,
): string {
  if (paidOn) return `Pagato il ${dateIt(paidOn)}`;
  if (status === 'CANCELLED') return `${DASH} (contratto annullato)`;
  if (!dueOn) return `${DASH} (scadenza non disponibile)`;
  return isOverdue(paidOn, dueOn, status, today) ? `Scaduto il ${dateIt(dueOn)}` : `Da pagare entro il ${dateIt(dueOn)}`;
}

export const CONTRACT_STATUS: Record<ContractStatus, string> = {
  DRAFT: 'Bozza',
  SIGNED: 'Firmato',
  CANCELLED: 'Annullato',
};
