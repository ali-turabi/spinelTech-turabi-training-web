import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject, type OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { getApiMessage } from '../../../common/utils/api-message';
import { ProfileStore } from '../../../common/services/profile-store.service';

import { ImageManagerComponent } from '../../../common/components/image-manager/image-manager.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-profile',
  standalone: true,
  imports: [ImageManagerComponent],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css',
})
export class ProfileComponent implements OnInit {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly profiles = inject(ProfileStore);
  private readonly destroyRef = inject(DestroyRef);

  get profile() { return this.profiles.profile(); }
  readonly profileImageUrl = this.profiles.profileImageUrl;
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
  }

  profileImageFailed(url: string): void {
    this.profiles.profileImageFailed(url);
  }

  photoChanged(path: string | null): void {
    const profile = this.profiles.profile();
    if (profile) this.profiles.update({ ...profile, profileImagePath: path });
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
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        error: (error: unknown) => {
          this.errorMessage = getApiMessage(error, 'Unable to load your profile.');
        },
      });
  }
}
