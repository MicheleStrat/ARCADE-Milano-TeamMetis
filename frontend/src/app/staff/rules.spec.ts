import {
  DWELL_OPTIONS, dataStatus, fillPercent, isOverThreshold, parseCapacity, peakOf, presenceSeries, stepTime, trendOf,
} from './rules';

describe('regole di affollamento', () => {
  it('la soglia comprende il 90% e la percentuale è per difetto', () => {
    expect([isOverThreshold(89, 100), isOverThreshold(90, 100)]).toEqual([false, true]);
    expect([fillPercent(899, 1000), isOverThreshold(899, 1000)]).toEqual([89, false]);
    expect([fillPercent(950, 900), isOverThreshold(950, 900)]).toEqual([105, true]);
  });

  it('presenza = entrati negli ultimi N minuti, a passi di 15', () => {
    const entries = [10, 20, 30, 40];
    expect(presenceSeries(entries, 15)).toEqual([10, 20, 30, 40]);
    expect(presenceSeries(entries, 30)).toEqual([10, 30, 50, 70]);
    expect(presenceSeries(entries, 360)).toEqual([10, 30, 60, 100]);
    expect(presenceSeries([], 90)).toEqual([]);
  });

  it('andamento rispetto a 30 minuti prima, con soglia di 5 punti di capienza', () => {
    expect(trendOf([100, 120], 1000)).toBeNull();
    expect(trendOf([100, 0, 150], 1000)).toBe('up');
    expect(trendOf([150, 0, 100], 1000)).toBe('down');
    expect(trendOf([100, 999, 149], 1000)).toBe('stable');
  });

  it('picco: a parità di valore il primo', () => {
    expect(peakOf([1, 5, 3, 5])).toEqual({ value: 5, step: 2 });
    expect(peakOf([])).toBeNull();
  });

  it('orari a passi di 15 minuti dalle 09:00', () => {
    expect([stepTime(1), stepTime(14), stepTime(34)]).toEqual(['09:15', '12:30', '17:30']);
  });

  it('capienza: solo interi da 1 a 100000', () => {
    expect(parseCapacity(' 900 ')).toBe(900);
    expect(parseCapacity('100000')).toBe(100000);
    for (const bad of ['', '0', '-5', '12.5', '12a', '1e3', '100001']) expect(parseCapacity(bad)).toBeNull();
  });

  it('permanenza da 15 a 360 a passi di 15', () => {
    expect([DWELL_OPTIONS[0], DWELL_OPTIONS.at(-1), DWELL_OPTIONS.length]).toEqual([15, 360, 24]);
    expect(DWELL_OPTIONS).toContain(90);
  });

  it('stato dei dati, con precedenza concluso, non aggiornato, pausa', () => {
    const base = { step: 5, finished: false, paused: false, missed: 0 };
    expect(dataStatus(base)).toBe('current');
    expect(dataStatus({ ...base, step: 0 })).toBe('waiting');
    expect(dataStatus({ ...base, paused: true })).toBe('paused');
    expect(dataStatus({ ...base, missed: 2 })).toBe('current');
    expect(dataStatus({ ...base, missed: 3 })).toBe('stale');
    expect(dataStatus({ ...base, missed: 3, paused: true })).toBe('stale');
    expect(dataStatus({ ...base, missed: 3, finished: true })).toBe('finished');
  });
});
