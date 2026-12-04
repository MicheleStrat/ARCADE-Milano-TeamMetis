import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

/**
 * Titolo della scheda. Con "indietro" il browser mostra quello salvato nella cronologia, mentre
 * document.title resta com'era: se poi la guardia riporta alla pagina di prima, riscrivere lo stesso
 * valore non aggiorna la scheda. In quel caso lo si svuota e lo si riscrive.
 */
@Injectable()
export class PageTitle extends TitleStrategy {
  private readonly document = inject(DOCUMENT);

  override updateTitle(state: RouterStateSnapshot): void {
    const title = this.buildTitle(state);
    if (title === undefined) return;
    if (this.document.title === title) this.document.title = '';
    this.document.title = title;
  }
}
