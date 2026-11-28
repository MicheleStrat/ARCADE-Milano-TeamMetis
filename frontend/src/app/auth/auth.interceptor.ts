import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { EMPTY, catchError, takeUntil, throwError } from 'rxjs';
import { SessionStore } from './session.store';

export const API = '/api/v1';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(`${API}/`) || request.url === `${API}/dev/token`) return next(request);

  const session = inject(SessionStore);
  const isLogout = request.url === `${API}/auth/logout`;
  const status = session.status();
  const allowed = status === 'authenticated' || (isLogout && status === 'logout-pending');
  if (!allowed) return EMPTY;

  const authorized = request.clone({ setHeaders: { Authorization: `Bearer ${session.token}` } });
  if (isLogout) return next(authorized);

  return next(authorized).pipe(
    // Alla fine della sessione la richiesta si annulla: una risposta in ritardo non arriva alla pagina.
    takeUntil(session.ended$),
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) session.clear('ended');
      return throwError(() => error);
    }),
  );
};
