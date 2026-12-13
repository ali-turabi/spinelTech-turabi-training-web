import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Subscription } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthSessionService } from './auth-session.service';
import { ImageApiService } from './image-api.service';

@Injectable()
export class ProfileImageStateService {
  private readonly api = inject(ImageApiService);
  private readonly lifetime = inject(DestroyRef);
  private readonly session = inject(AuthSessionService);
  private readonly current = signal<string | null>(null);
  private request?: Subscription;
  readonly url = this.current.asReadonly();
  readonly error = signal('');

  constructor() {
    this.lifetime.onDestroy(() => this.clear());
  }

  refresh(): void {
    this.request?.unsubscribe();
    this.error.set('');
    const version = this.session.sessionVersion;
    this.request = this.api.privateProfile().pipe(takeUntilDestroyed(this.lifetime)).subscribe({
      next: blob => {
        if (this.session.sessionVersion === version) this.setUrl(URL.createObjectURL(blob));
      },
      error: error => {
        if (this.session.sessionVersion !== version) return;
        if (error instanceof HttpErrorResponse && error.status === 404) this.setUrl(null);
        else this.error.set('Could not load your profile image.');
      },
    });
  }

  clear(): void {
    this.request?.unsubscribe();
    this.setUrl(null);
    this.error.set('');
  }

  private setUrl(url: string | null): void {
    const previous = this.current();
    this.current.set(url);
    if (previous) URL.revokeObjectURL(previous);
  }
}
