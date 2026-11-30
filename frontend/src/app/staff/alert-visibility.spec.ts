import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from '../app';
import { routes } from '../app.routes';
import { SessionStore, staffUser } from '../auth/session.store';
import { CHANNEL_FACTORY } from '../auth/tab-sync';
import { AlertBand } from './alert-band';
import { CrowdPage } from './crowd-page';
import { DataStatusBar } from './data-status';
import { fakeSource } from './fake-source';
import { OPS_SOURCE } from './ops-source';
import { StaffSettings } from './settings';
import { Simulation } from './simulation';

describe('visibilità degli allarmi', () => {
  let fake: ReturnType<typeof fakeSource>;

  beforeEach(() => {
    fake = fakeSource();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: OPS_SOURCE, useValue: fake.source },
        { provide: CHANNEL_FACTORY, useValue: () => ({ onmessage: null, postMessage() {}, close() {} }) },
      ],
    });
  });

  afterEach(() => TestBed.inject(Simulation).reset());

  async function create<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    const element = fixture.nativeElement as HTMLElement;
    const show = async (step: number, changes = {}) => {
      fake.set(step, changes);
      await fixture.whenStable();
    };
    await fixture.whenStable();
    return { fixture, element, show };
  }

  it('l’allarme si vede in tutte le pagine dello staff, una volta sola', async () => {
    const { fixture, element, show } = await create(App);
    TestBed.inject(SessionStore).start('t', staffUser('mario'));
    const router = TestBed.inject(Router);
    await show(14);
    for (const path of ['/staff/affollamento', '/staff/ingressi', '/staff/stand']) {
      await router.navigateByUrl(path);
      await fixture.whenStable();
      const lines = element.querySelectorAll('.alert-line');
      expect(lines.length, path).toBe(1);
      expect(lines[0].textContent, path).toContain('ALLARME Padiglione 2: 105%');
    }
    TestBed.inject(SessionStore).clear('logged-out');
  });

  it('annuncia solo gli allarmi nuovi, non a ogni aggiornamento', async () => {
    const { fixture, element, show } = await create(AlertBand);
    const spoken = () => element.querySelector('[aria-live="assertive"]')!.textContent!.trim();
    await show(5);
    expect(spoken()).toBe('');
    await show(11);
    expect(spoken()).toBe('Nuovo allarme: Padiglione 2 al 90% o oltre');
    await show(14);
    expect(spoken()).toBe('Nuovo allarme: Padiglione 2 al 90% o oltre');
    // Un secondo padiglione si annuncia da solo, e di nuovo se rientra e poi torna in allarme.
    const settings = TestBed.inject(StaffSettings);
    for (let round = 0; round < 2; round++) {
      settings.setCapacity('P1', '100');
      await fixture.whenStable();
      expect(spoken()).toBe('Nuovo allarme: Padiglione 1 al 90% o oltre');
      settings.setCapacity('P1', '1200');
      await fixture.whenStable();
      expect(spoken()).toBe('');
    }
    await show(20);
    await show(14);
    expect(spoken()).toBe('Nuovo allarme: Padiglione 2 al 90% o oltre');
    // Il testo visibile, che cambia a ogni passo, non è una zona annunciata.
    for (const visible of element.querySelectorAll('.alert-line, .all-clear')) {
      expect(visible.closest('[aria-live], [role="status"], [role="alert"]')).toBeNull();
    }
  });

  it('la barra di stato annuncia i cambi di stato, non l’orario', async () => {
    const { element, show } = await create(DataStatusBar);
    const spoken = () => element.querySelector('[role="status"]')!.textContent!.trim();
    await show(5);
    expect(spoken()).toBe('Dati aggiornati');
    await show(6);
    expect(spoken()).toBe('Dati aggiornati');
    await show(6, { missed: 3 });
    expect(spoken()).toBe('Dati non aggiornati');
    expect(element.querySelector('.data-status')!.closest('[role], [aria-live]')).toBeNull();
    expect(element.querySelector('.data-status')!.textContent).toContain('Dati non aggiornati dalle 10:30');
  });

  it('a dati fermi ogni riquadro dice che i valori non sono attuali', async () => {
    const { element, show } = await create(CrowdPage);
    await show(14);
    expect(element.querySelectorAll('.pavilion .old-data').length).toBe(0);
    for (const changes of [{ paused: true }, { missed: 3 }, { finished: true }]) {
      await show(14, changes);
      const marks = [...element.querySelectorAll('.pavilion .old-data')].map((m) => m.textContent!.trim());
      expect(marks).toEqual(Array(3).fill('Dati delle 12:30, non attuali'));
    }
    await show(0, { missed: 3 });
    expect(element.querySelectorAll('.pavilion .old-data').length).toBe(0);
  });
});
