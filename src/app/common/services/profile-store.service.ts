
import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defer, map, of, takeUntil, tap, timeout, type Observable } from 'rxjs';
import { AuthSessionService } from './auth-session.service';
import { HttpClientService } from './http-client.service';
import { imageUrl } from '../utils/image-url';

@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private readonly session = inject(AuthSessionService);
  private readonly api = inject(HttpClientService);

  private readonly state = signal<any>(null);

  readonly profile = computed(() => {
    const entry = this.state();

    return entry?.version === this.session.sessionVersion
      ? entry.profile
      : null;
  });

  readonly profileImageUrl = computed(() => {
    const path = this.profile()?.profileImagePath;

    return path ? imageUrl(this.api.baseUrl, path, 'user') : null;
  });

  constructor() {
    this.session.sessionChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.clear());
  }

  load(): Observable<any> {
    return defer(() => {
      const profile = this.profile();

      if (profile) return of(profile);

      const version = this.session.sessionVersion;

      return this.fetch().pipe(
        takeUntil(this.session.sessionChanges),
        tap(profile => this.update(profile, version))
      );
    });
  }

  fetch(accessToken?: string): Observable<any> {
    const headers = accessToken
      ? { Authorization: 'Bearer ' + accessToken }
      : undefined;

    return this.api.get<any>(
      'account/profile',
      undefined,
      headers
    ).pipe(
      timeout(10000),

      map(response => {
        const profile = response?.data;

        if (
          response?.success !== true ||
          !profile ||
          (profile.role !== 'Admin' &&
           profile.role !== 'Customer')
        ) {
          throw new Error('The server did not return a valid profile.');
        }

        return profile;
      }),
    );
  }

  update(
    profile: any,
    version = this.session.sessionVersion
  ): void {
    if (
      version === this.session.sessionVersion &&
      this.session.getAccessToken()
    ) {
      this.state.set({ version, profile });
    }
  }

  private clear(): void {
    this.state.set(null);
  }
}
