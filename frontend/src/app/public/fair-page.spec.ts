import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';

async function visit(url: string) {
  TestBed.configureTestingModule({ providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()] });
  const harness = await RouterTestingHarness.create(url);
  const element = harness.routeNativeElement as HTMLElement;
  const text = () => element.textContent!.replace(/\s+/g, ' ');
  const link = (href: string) => element.querySelector(`a[href="${href}"]`);
  return { element, text, link, router: TestBed.inject(Router), server: TestBed.inject(HttpTestingController) };
}

describe('pagina della fiera', () => {
  it('è la pagina iniziale del sito, senza accesso e senza chiamare il backend', async () => {
    const { text, router, server } = await visit('/');
    expect(router.url).toBe('/');
    expect(text()).toContain('ARCADE Milano');
    for (const area of ['Console & PC', 'Esports & Community', 'Indie, Retro & Cosplay']) expect(text()).toContain(area);
    server.verify();
  });

  it('"Vuoi partecipare?" porta le aziende agli stand e dice che è una richiesta', async () => {
    const { element, text, link } = await visit('/');
    const headings = [...element.querySelectorAll('h2')].map((h) => h.textContent!.trim());
    expect(headings).toContain('Vuoi partecipare?');
    expect(link('/espositori/stand')).not.toBeNull();
    expect(text()).toContain('non è una prenotazione confermata');
  });

  it('date e sede 2026 non sono inventate', async () => {
    const { text } = await visit('/');
    expect(text()).toContain('da annunciare');
  });

  it('mostra le foto, con la scritta che sono illustrative', async () => {
    const { element, text } = await visit('/');
    expect(element.querySelector('.hero img')?.getAttribute('src')).toBe('foto-locali/fiera.jpg');
    const esports = [...element.querySelectorAll('.tile')].find((t) => t.textContent!.includes('Esports'))!;
    expect(esports.querySelector('img')?.getAttribute('src')).toBe('foto-locali/esport.jpg');
    const tile = (name: string) => [...element.querySelectorAll('.tile')].find((t) => t.textContent!.includes(name))!;
    expect(tile('Console & PC').querySelector('img')?.getAttribute('src')).toBe('foto-locali/console.jpg');
    expect(tile('Cosplay').querySelector('img')?.getAttribute('src')).toBe('foto-locali/cosplay.webp');
    expect([...element.querySelectorAll('img')].every((i) => i.getAttribute('alt'))).toBe(true);
    expect(text()).toContain('Foto illustrative');
  });

  it('cita l’autore della foto con licenza libera, solo finché la foto c’è', async () => {
    const { element, text } = await visit('/');
    expect(text()).toContain('The Conmunity - Pop Culture Geek, CC BY 2.0');
    element.querySelector('img[src="foto-locali/console.jpg"]')!.dispatchEvent(new Event('error'));
    await new Promise((done) => setTimeout(done));
    expect(text()).not.toContain('CC BY 2.0');
    expect(text()).toContain('Foto illustrative');
  });

  it('se le foto mancano la pagina resta in ordine, senza immagini rotte', async () => {
    const { element, text } = await visit('/');
    element.querySelectorAll('img').forEach((i) => i.dispatchEvent(new Event('error')));
    await new Promise((done) => setTimeout(done));
    expect(element.querySelectorAll('img').length).toBe(0);
    expect(element.querySelector('.hero.photo')).toBeNull();
    expect(text()).not.toContain('Foto illustrative');
    expect(element.querySelector('h1')!.textContent).toContain('ARCADE Milano');
  });

  it('le schermate riservate chiedono ancora l’accesso', async () => {
    const { router } = await visit('/home');
    expect(router.url).toBe('/accesso');
  });
});
