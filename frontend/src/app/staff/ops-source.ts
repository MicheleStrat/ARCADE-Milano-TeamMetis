import { InjectionToken, Signal, inject } from '@angular/core';
import { Simulation } from './simulation';

export type PavilionCode = 'P1' | 'P2' | 'P3';

export interface PavilionFeed {
  code: PavilionCode;
  name: string;
  /** Persone entrate nel padiglione in ogni passo di 15 minuti già trascorso. */
  entries: number[];
}

export interface OpsSnapshot {
  /** Passi ricevuti: 0 = nessun dato. */
  step: number;
  pavilions: PavilionFeed[];
  /** Ingressi in fiera, ogni persona una volta al giorno. Non è la somma dei padiglioni. */
  hallEntries: number[];
  stands: { code: string; visits: number[] }[];
}

export interface Feed {
  paused: boolean;
  finished: boolean;
  /** Aggiornamenti mancati di seguito. */
  missed: number;
}

/** Un domani una sorgente che legge /ops/* sostituisce la simulazione. */
export interface OpsSource {
  readonly demo: boolean;
  readonly snapshot: Signal<OpsSnapshot>;
  readonly feed: Signal<Feed>;
}

export const OPS_SOURCE = new InjectionToken<OpsSource>('dati operativi', {
  providedIn: 'root',
  factory: () => inject(Simulation),
});
