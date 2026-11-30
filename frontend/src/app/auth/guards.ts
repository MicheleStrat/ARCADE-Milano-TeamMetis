import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { homePath, loginPath } from './areas';
import { Area, SessionStore } from './session.store';

/** Protegge le schermate; i dati li deve proteggere il backend. */
export const areaGuard = (area: Area): CanActivateFn => () => {
  const session = inject(SessionStore);
  const current = session.status() === 'authenticated' ? session.user!.area : null;
  if (current === area) return true;
  return inject(Router).parseUrl(current ? homePath(current) : loginPath(area));
};

/** Pagine di accesso: con una sessione aperta si torna alla propria area. */
export const guestGuard: CanActivateFn = () => {
  const session = inject(SessionStore);
  if (session.status() !== 'authenticated') return true;
  return inject(Router).parseUrl(homePath(session.user!.area));
};
