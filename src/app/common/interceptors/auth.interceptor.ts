import { HttpErrorResponse, HttpResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, of, switchMap, takeUntil, throwError } from 'rxjs';
import { AuthSessionService } from '../services/auth-session.service';
import { HttpClientService } from '../services/http-client.service';
import { ProfileStore } from '../services/profile-store.service';
import { SessionRefreshService } from '../services/session-refresh.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const api = inject(HttpClientService);
  const url = request.url.split(/[?#]/, 1)[0];
  const prefix = api.baseUrl + '/';
  if (!url.startsWith(prefix) || request.headers.has('Authorization')) return next(request);

  const path = url.slice(prefix.length).toLowerCase().replace(/\/+$/, '');
  if (['system-lookups/toast-templates', 'account/login', 'account/register', 'account/refresh-token'].includes(path)) return next(request);

  const session = inject(AuthSessionService);
  const refresh = inject(SessionRefreshService);
  const profiles = inject(ProfileStore);
  const token = session.getAccessToken();
  if (!token) return next(request);
  const withToken = (value: string) => request.clone({ setHeaders: { Authorization: 'Bearer ' + value } });

  return next(withToken(token)).pipe(
    catchError(error => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || path === 'account/logout') {
        return throwError(() => error);
      }
      return refresh.refresh(token).pipe(switchMap(value => {
        // The revalidation already fetched the answer to the original profile request.
        if (path === 'account/profile' && request.method === 'GET') {
          return of(new HttpResponse({ body: { success: true, data: profiles.profile() }, url: request.url }));
        }
        return next(withToken(value));
      }));
    }),
    takeUntil(session.sessionChanges),
  );
};
