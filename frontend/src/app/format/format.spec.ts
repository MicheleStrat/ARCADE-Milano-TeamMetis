import { DASH, dateIt, decimal, isoDay, money, paymentStatus, ratioPercent, signedPercent } from './format';

const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formattazione', () => {
  it('un valore mancante è un trattino, lo zero resta zero', () => {
    for (const format of [money, decimal, signedPercent, ratioPercent]) {
      expect(format(null)).toBe(DASH);
      expect(format(undefined)).toBe(DASH);
      expect(format(0)).not.toBe(DASH);
    }
    expect(decimal(0)).toBe('0');
    expect(dateIt(null)).toBe(DASH);
  });

  it('euro e date in italiano', () => {
    expect(plain(money(10945.9))).toBe('10.945,90 €');
    expect(dateIt('2026-12-03')).toBe('03/12/2026');
    expect(isoDay(new Date(2026, 10, 5, 23, 30))).toBe('2026-11-05');
  });

  it('lo sconto è una frazione, la variazione è già una percentuale', () => {
    expect(ratioPercent(0.05)).toBe('5%');
    expect(signedPercent(12.5)).toBe('+12,5%');
    expect(signedPercent(-3)).toBe('-3%');
    expect(signedPercent(0)).toBe('0%');
  });

  it('stato dei pagamenti', () => {
    const today = '2026-11-28';
    expect(paymentStatus('2026-10-01', '2026-10-10', 'SIGNED', today)).toBe('Pagato il 01/10/2026');
    expect(paymentStatus('2026-10-01', null, 'CANCELLED', today)).toBe('Pagato il 01/10/2026');
    expect(paymentStatus(null, '2026-10-10', 'CANCELLED', today)).toBe('— (contratto annullato)');
    expect(paymentStatus(null, null, 'SIGNED', today)).toBe('— (scadenza non disponibile)');
    expect(paymentStatus(null, '2026-11-27', 'SIGNED', today)).toBe('Scaduto il 27/11/2026');
    expect(paymentStatus(null, '2026-11-28', 'SIGNED', today)).toBe('Da pagare entro il 28/11/2026');
  });
});
