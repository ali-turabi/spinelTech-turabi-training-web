import { computed, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defer, finalize, map, of, shareReplay, takeUntil, tap, timeout, type Observable } from 'rxjs';
import { AuthSessionService } from './auth-session.service';
import { HttpClientService } from './http-client.service';
import { ImageApiService } from './image-api.service';

export interface UserProfile {
  readonly id: number;
  readonly fullName: string;
  readonly email: string;
  readonly role: 'Admin' | 'Customer';
  readonly profileImagePath: string | null;
}

interface ProfileResponse {
  success: boolean;
  data?: UserProfile;
}

@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private readonly session = inject(AuthSessionService);
  private readonly api = inject(HttpClientService);
  private readonly images = inject(ImageApiService);
  private readonly state = signal<{ version: number; profile: UserProfile } | null>(null);
  private readonly failedImageUrl = signal<string | null>(null);
  private pending?: { version: number; request: Observable<UserProfile> };

  readonly profile = computed(() => {
    const entry = this.state();
    return entry?.version === this.session.sessionVersion ? entry.profile : null;
  });

  readonly profileImageUrl = computed(() => {
    const path = this.profile()?.profileImagePath;
    const url = path ? this.images.publicUrl(path, 'user') : null;
    return url === this.failedImageUrl() ? null : url;
  });

  constructor() {
    this.session.sessionChanges.pipe(takeUntilDestroyed()).subscribe(() => this.clear());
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
          if (this.pending?.version === version) this.pending = undefined;
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.pending = { version, request };
      return request;
    });
  }

  fetch(accessToken?: string): Observable<UserProfile> {
    const headers = accessToken ? { Authorization: 'Bearer ' + accessToken } : undefined;
    return this.api.get<ProfileResponse>('account/profile', undefined, headers).pipe(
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

  profileImageFailed(url: string): void {
    if (this.profileImageUrl() === url) this.failedImageUrl.set(url);
  }

  private clear(): void {
    this.failedImageUrl.set(null);
    this.state.set(null);
    this.pending = undefined;
  }
}
