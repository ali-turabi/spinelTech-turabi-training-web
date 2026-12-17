import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';

interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

const SESSION_KEY = 'turabi.auth.session';

@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  private tokens = this.restoreTokens();
  private readonly version = signal(0);
  private readonly changes = new Subject<void>();
  readonly sessionChanges = this.changes.asObservable();
  private readonly router = inject(Router);

  get sessionVersion(): number {
    return this.version();
  }

  setTokens(accessToken: string, refreshToken: string): void {
    this.version.update(version => version + 1);
    this.replaceTokens(accessToken, refreshToken);
    this.changes.next();
  }

  replaceTokens(accessToken: string, refreshToken: string): void {
    this.tokens = { accessToken, refreshToken };

    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.tokens));
    } catch {
      // The current session can still work in memory if storage is unavailable.
    }
  }

  getAccessToken(): string | null {
    return this.tokens?.accessToken ?? null;
  }

  getRefreshToken(): string | null {
    return this.tokens?.refreshToken ?? null;
  }

  clearTokens(): void {
    this.version.update(version => version + 1);
    this.tokens = null;
    this.changes.next();

    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // The in-memory session has already been cleared.
    }
  }

  endSession(): void {
    this.clearTokens();
    void this.router.navigateByUrl('/account/login', { replaceUrl: true });
  }

  private restoreTokens(): SessionTokens | null {
    try {
      const stored = sessionStorage.getItem(SESSION_KEY);
      if (!stored) {
        return null;
      }

      const tokens: Partial<SessionTokens> | null = JSON.parse(stored);
      if (
        typeof tokens?.accessToken === 'string' && tokens.accessToken.trim() &&
        typeof tokens.refreshToken === 'string' && tokens.refreshToken.trim()
      ) {
        return { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
      }
    } catch {
      // Unavailable storage or invalid data leaves the user signed out.
    }

    return null;
  }
}

interface SessionClaims {
  exp?: number;
  role?: string;
  'http://schemas.microsoft.com/ws/2008/06/identity/claims/role'?: string;
}

// These claims are client-side hints. The API validates the access token.
export function readSessionClaims(token: string): SessionClaims | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return null;
  }
}
