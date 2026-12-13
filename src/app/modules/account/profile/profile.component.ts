import { Component, DestroyRef, inject, type OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { getApiMessage } from '../../../common/utils/api-message';
import { ProfileStore } from '../../../common/services/profile-store.service';

import { ImageManagerComponent } from '../../../common/components/image-manager.component';
import { ProfileImageStateService } from '../../../common/services/profile-image-state.service';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [ImageManagerComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css',
})
export class ProfileComponent implements OnInit {
  private readonly profiles = inject(ProfileStore);
  private readonly destroyRef = inject(DestroyRef);

  get profile() { return this.profiles.profile(); }
  readonly profileImage = inject(ProfileImageStateService);
  isLoading = false;
  errorMessage = '';

  get initials(): string {
    const name = this.profile?.fullName;

    if (typeof name !== 'string') {
      return '';
    }

    return name.trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => Array.from(part)[0]?.toUpperCase() ?? '')
      .join('');
  }

  ngOnInit(): void {
    this.loadProfile();
    if (!this.profileImage.url()) this.profileImage.refresh();
  }

  photoChanged(): void {
    this.profileImage.refresh();
    this.profiles.reload().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      error: error => { this.errorMessage = getApiMessage(error, 'Unable to refresh your profile.'); },
    });
  }

  loadProfile(): void {
    if (this.isLoading) {
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.profiles.load()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isLoading = false;
        }),
      )
      .subscribe({
        error: (error: unknown) => {
          this.errorMessage = getApiMessage(error, 'Unable to load your profile.');
        },
      });
  }
}
