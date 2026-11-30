import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { authInterceptor } from './auth/auth.interceptor';
import { SessionStore, exhibitorUser } from './auth/session.store';
import { CHANNEL_FACTORY } from './auth/tab-sync';

describe('applicazione e sessione', () => {
  async function open() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: CHANNEL_FACTORY, useValue: () => ({ onmessage: null, postMessage() {}, close() {} }) },
      ],
    });
    const session = TestBed.inject(SessionStore);
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    session.start('t', exhibitorUser(7));
    session.profile.set({ exhibitorId: 7, exhibitorCode: 'ESP7', legalName: 'Nome Riservato', categoryName: 'C' });
    await router.navigateByUrl('/visite');
    await fixture.whenStable();
    const text = () => (fixture.nativeElement as HTMLElement).textContent!;
    return { session, router, fixture, text };
  }

  it('durante un logout non confermato non resta nessun dato sullo schermo', async () => {
    const { session, fixture, text } = await open();
    expect(text()).toContain('Nome Riservato');
    session.lock();
    await fixture.whenStable();
    expect(text()).toContain('Logout non confermato');
    expect(text()).not.toContain('Nome Riservato');
    expect(text()).not.toContain('Visite');
    session.clear('logged-out');
  });

  it('finita la sessione torna all’accesso e mostra il messaggio', async () => {
    const { session, router, fixture, text } = await open();
    session.clear('logged-out');
    await fixture.whenStable();
    expect(router.url).toBe('/accesso');
    expect(text()).toContain('Sei uscito');
    expect(text()).not.toContain('Nome Riservato');
  });
});
