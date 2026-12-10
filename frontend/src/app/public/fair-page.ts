import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Foto illustrative prese dal web: solo quella delle console ha una licenza libera verificata.
 * Se un file manca, la pagina si mostra senza quella foto.
 */
const HERO = { src: 'foto-locali/fiera.jpg', alt: 'Folla tra gli stand di una fiera di videogiochi' };

/** Le tre aree della fiera: i nomi sono quelli dei padiglioni nel database, le frasi sono bozze. */
const AREAS = [
  {
    code: 'P1', name: 'Console & PC', text: 'I videogiochi su console e computer.',
    photo: { src: 'foto-locali/console.jpg', alt: 'Visitatori che provano le console a uno stand PlayStation' },
  },
  {
    code: 'P2', name: 'Esports & Community', text: 'Le competizioni e le community di chi gioca.',
    photo: { src: 'foto-locali/esport.jpg', alt: 'Squadre ai computer durante un torneo, con il pubblico' },
  },
  {
    code: 'P3', name: 'Indie, Retro & Cosplay', text: 'Gli studi indipendenti, i giochi di una volta e i costumi.',
    photo: { src: 'foto-locali/cosplay.webp', alt: 'Tre cosplayer in costume tra gli stand di una fiera' },
  },
];

@Component({
  selector: 'app-fair-page',
  imports: [RouterLink],
  template: `
    <section class="hero" [class.photo]="shown(hero)">
      @if (shown(hero)) { <img [src]="hero.src" [alt]="hero.alt" (error)="drop(hero.src)"> }
      <div class="hero-text">
        <h1>ARCADE Milano</h1>
        <p>Videogiochi, esport, indie e cosplay nella stessa fiera.</p>
        <a class="cta" routerLink="/espositori">Sei un’azienda? Esponi con noi</a>
      </div>
    </section>

    <h2>Cosa trovi in fiera</h2>
    <div class="tiles">
      @for (a of areas; track a.code) {
        <section class="panel tile">
          @if (a.photo && shown(a.photo)) { <img [src]="a.photo.src" [alt]="a.photo.alt" (error)="drop(a.photo.src)"> }
          <p class="hint">Padiglione {{ a.code }}</p>
          <h3>{{ a.name }}</h3>
          <p>{{ a.text }}</p>
        </section>
      }
    </div>

    <section class="panel">
      <h2>Quando e dove</h2>
      <dl>
        <dt>Città</dt><dd>Milano</dd>
        <dt>Date 2026</dt><dd>da annunciare</dd>
        <dt>Sede</dt><dd>da annunciare</dd>
        <dt>Biglietti</dt><dd>informazioni in arrivo</dd>
      </dl>
    </section>

    <section class="panel join">
      <h2>Vuoi partecipare?</h2>
      <p>Se hai un’azienda puoi chiedere uno stand: scegli quello libero che fa per te e invia la richiesta.
        La valuta il commerciale: non è una prenotazione confermata e non si paga online.</p>
      <p class="actions">
        <a class="cta" routerLink="/espositori/stand">Richiedi il tuo stand</a>
        <a routerLink="/espositori">Padiglioni e prezzi</a>
      </p>
    </section>

    <p class="hint">Testi in bozza.@if (hasPhotos()) { Foto illustrative, scattate ad altri eventi. }
      @if (shown(areas[0].photo)) {
        Foto di Console &amp; PC: The Conmunity - Pop Culture Geek, <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>.
      }
    </p>
  `,
})
export class FairPage {
  readonly hero = HERO;
  readonly areas = AREAS;
  private readonly missing = signal<ReadonlySet<string>>(new Set());

  shown(photo: { src: string }): boolean {
    return !this.missing().has(photo.src);
  }

  hasPhotos(): boolean {
    return [HERO, ...AREAS.map((a) => a.photo)].some((photo) => !!photo && this.shown(photo));
  }

  drop(src: string): void {
    this.missing.update((all) => new Set([...all, src]));
  }
}
