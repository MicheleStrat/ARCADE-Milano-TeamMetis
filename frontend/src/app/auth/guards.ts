import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from './session.store';

export const sessionGuard: CanActivateFn = () =>
  inject(SessionStore).status() === 'authenticated' || inject(Router).parseUrl('/accesso');

export const guestGuard: CanActivateFn = () =>
  inject(SessionStore).status() !== 'authenticated' || inject(Router).parseUrl('/riepilogo');
