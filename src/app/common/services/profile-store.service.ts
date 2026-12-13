import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { defer, finalize, map, of, shareReplay, takeUntil, tap, timeout, type Observable } from 'rxjs';
import { AuthSessionService } from './auth-session.service';
import { HttpClientService } from './http-client.service';

export interface UserProfile {
  readonly id: number;
  readonly fullName: string;
  readonly email: string;
  readonly role: 'Admin' | 'Customer';
  readonly hasProfileImage: boolean;
}

interface ProfileResponse {
  success: boolean;
  data?: UserProfile;
}

@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private readonly session = inject(AuthSessionService);
  private readonly api = inject(HttpClientService);
  private readonly http = inject(HttpClient);
  private readonly state = signal<{ version: number; profile: UserProfile } | null>(null);
  private pending?: { version: number; request: Observable<UserProfile> };

  readonly profile = computed(() => {
    const entry = this.state();
    return entry?.version === this.session.sessionVersion ? entry.profile : null;
  });

  constructor() {
    this.session.sessionChanges.subscribe(() => this.clear());
  }

  load(): Observable<UserProfile> {
    return defer(() => {
      const profile = this.profile();
      return profile ? of(profile) : this.reload();
    });
  }

  reload(): Observable<UserProfile> {
    return defer(() => {
      const version = this.session.sessionVersion;
      if (this.pending?.version === version) return this.pending.request;

      const request = this.fetch().pipe(
        takeUntil(this.session.sessionChanges),
        tap(profile => this.update(profile, version)),
        finalize(() => {
          if (this.pending?.request === request) this.pending = undefined;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.pending = { version, request };
      return request;
    });
  }

  fetch(accessToken?: string): Observable<UserProfile> {
    return this.http.get<ProfileResponse>(this.api.baseUrl + '/account/profile', {
      headers: accessToken ? { Authorization: 'Bearer ' + accessToken } : {},
    }).pipe(
      timeout(10000),
      map(response => {
        const profile = response?.data;
        if (response?.success !== true || !profile ||
            (profile.role !== 'Admin' && profile.role !== 'Customer')) {
          throw new Error('The server did not return a valid profile.');
        }
        return profile;
      }),
    );
  }

  update(profile: UserProfile, version = this.session.sessionVersion): void {
    if (version === this.session.sessionVersion && this.session.getAccessToken()) {
      this.state.set({ version, profile });
    }
  }

  clear(): void {
    this.state.set(null);
    this.pending = undefined;
  }
}
