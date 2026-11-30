import { TestBed } from '@angular/core/testing';
import { SessionStore, staffUser } from '../auth/session.store';
import { dataStatus, isOverThreshold, presenceSeries } from './rules';
import { StaffSettings } from './settings';
import { Simulation, TICK_MS } from './simulation';
import { alertsOf, pavilionViews } from './views';

describe('simulazione', () => {
  let simulation: Simulation;
  let settings: StaffSettings;
  let session: SessionStore;

  beforeEach(() => {
    vi.useFakeTimers();
    session = TestBed.inject(SessionStore);
    simulation = TestBed.inject(Simulation);
    settings = TestBed.inject(StaffSettings);
    session.start('t', staffUser('mario'));
    simulation.start();
  });

  afterEach(() => {
    simulation.reset();
    vi.useRealTimers();
  });

  const run = (ticks: number) => vi.advanceTimersByTime(ticks * TICK_MS);
  const views = () => pavilionViews(simulation.snapshot(), settings.capacities(), settings.dwell());
  const status = () => dataStatus({ step: simulation.snapshot().step, ...simulation.feed() });

  it('avanza di un passo ogni tre secondi e finisce alle 17:30', () => {
    expect(status()).toBe('waiting');
    run(1);
    expect(simulation.snapshot().step).toBe(1);
    run(100);
    expect(simulation.snapshot().step).toBe(34);
    expect(status()).toBe('finished');
  });

  it('con i valori iniziali solo P2 supera il 90% e poi rientra', () => {
    run(34);
    const capacities = settings.capacities();
    const over = simulation.snapshot().pavilions.map((p) =>
      presenceSeries(p.entries, 90).flatMap((value, i) => (isOverThreshold(value, capacities[p.code]) ? [i + 1] : [])));
    expect(over[0]).toEqual([]);
    expect(over[1]).toEqual([11, 12, 13, 14, 15, 16, 17]);
    expect(over[2]).toEqual([]);
  });

  it('è ripetibile e "Ricomincia" cancella avvisi e picchi precedenti', () => {
    run(14);
    const first = JSON.stringify(simulation.snapshot());
    expect(alertsOf(views()).map((v) => v.code)).toEqual(['P2']);
    simulation.restart();
    expect(simulation.snapshot().step).toBe(0);
    expect(alertsOf(views())).toEqual([]);
    expect(views()[1].peak).toBeNull();
    expect(views()[1].trend).toBeNull();
    run(14);
    expect(JSON.stringify(simulation.snapshot())).toBe(first);
  });

  it('pausa e interruzione hanno stati diversi', () => {
    run(3);
    simulation.togglePause();
    run(10);
    expect([simulation.snapshot().step, status()]).toEqual([3, 'paused']);
    simulation.togglePause();
    simulation.toggleInterrupt();
    run(2);
    expect(status()).toBe('current');
    run(1);
    expect([simulation.snapshot().step, status()]).toEqual([3, 'stale']);
    simulation.togglePause();
    expect(status()).toBe('stale');
    simulation.togglePause();
    simulation.toggleInterrupt();
    run(1);
    expect([simulation.snapshot().step, status()]).toEqual([4, 'current']);
  });

  it('alla fine della sessione si azzerano simulazione, capienze e permanenza', () => {
    run(5);
    expect(settings.setCapacity('P1', '50')).toBe(true);
    settings.setDwell(30);
    session.clear('logged-out');
    run(5);
    expect(simulation.snapshot().step).toBe(0);
    expect(simulation.running()).toBe(false);
    expect(settings.capacities().P1).toBe(1200);
    expect(settings.dwell()).toBe(90);
  });

  it('una capienza o una permanenza non valide lasciano il valore precedente', () => {
    expect(settings.setCapacity('P1', 'abc')).toBe(false);
    settings.setDwell(20);
    expect([settings.capacities().P1, settings.dwell()]).toEqual([1200, 90]);
  });

  it('gli avvisi sono ordinati dal più pieno', () => {
    run(14);
    settings.setCapacity('P1', '100');
    expect(alertsOf(views()).map((v) => v.code)).toEqual(['P1', 'P2']);
  });
});
