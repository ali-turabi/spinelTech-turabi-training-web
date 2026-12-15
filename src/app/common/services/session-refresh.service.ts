import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, defer, finalize, map, of, shareReplay, switchMap, takeUntil, throwError, timeout, type Observable } from 'rxjs';
import { ToastService } from '../components/toast/toast.service';
import { AccountService } from '../../modules/account/services/account.service';
import { AuthSessionService } from './auth-session.service';
import { ProfileStore } from './profile-store.service';

@Injectable({ providedIn: 'root' })
export class SessionRefreshService {
  private readonly account = inject(AccountService);
  private readonly session = inject(AuthSessionService);
  private readonly profiles = inject(ProfileStore);
  private readonly toast = inject(ToastService);
  private pending?: Observable<string>;
  private rotated?: { accessToken: string; refreshToken: string };

  constructor() {
    this.session.sessionChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.pending = undefined;
      this.rotated = undefined;
    });
  }

  refresh(rejectedToken: string): Observable<string> {
    return defer(() => {
      if (this.pending) return this.pending;
      const currentToken = this.session.getAccessToken();
      const refreshToken = this.session.getRefreshToken();
      if (!currentToken || !refreshToken) return throwError(() => new Error('Session has ended.'));
      if (currentToken !== rejectedToken) return of(currentToken);

      const oldRole = this.profiles.profile()?.role ?? this.tokenRole(currentToken);
      const rotate = this.rotated ? of(this.rotated) : this.account.refreshToken(refreshToken).pipe(
        timeout(10000),
        map(result => {
          const { accessToken, refreshToken } = result?.data ?? {};
          if (result?.success !== true || typeof accessToken !== 'string' || !accessToken.trim() ||
              typeof refreshToken !== 'string' || !refreshToken.trim()) {
            throw new HttpErrorResponse({ status: 401 });
          }
          return this.rotated = { accessToken, refreshToken };
        }),
      );

      const request = rotate.pipe(
        // An explicit Authorization header skips the interceptor's refresh path.
        switchMap(tokens => this.profiles.fetch(tokens.accessToken).pipe(map(profile => {
          if (oldRole && profile.role !== oldRole) {
            this.account.logout(tokens.refreshToken, tokens.accessToken).subscribe({ error: () => {} });
            throw new HttpErrorResponse({ status: 403 });
          }
          this.session.replaceTokens(tokens.accessToken, tokens.refreshToken);
          this.profiles.update(profile);
          this.rotated = undefined;
          return tokens.accessToken;
        }))),
        takeUntil(this.session.sessionChanges),
        catchError(error => {
          if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
            this.toast.warning('Session expired', 'Sign in again to continue.');
            this.session.endSession();
          }
          return throwError(() => error);
        }),
        finalize(() => { if (this.pending === request) this.pending = undefined; }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.pending = request;
      return request;
    });
  }

  private tokenRole(token: string): string | undefined {
    try {
      const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return claims.role ?? claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
    } catch {
      return undefined;
    }
  }
}
