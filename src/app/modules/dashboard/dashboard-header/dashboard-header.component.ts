import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { AccountService } from '../../account/services/account.service';
import { NotificationStateService } from '../../notifications/services/notification-state.service';
import { LiveOrdersService } from '../../orders/services/live-orders.service';
import { AuthSessionService } from '../../../common/services/auth-session.service';
import { SessionRefreshService } from '../../../common/services/session-refresh.service';
import { ProfileStore } from '../../../common/services/profile-store.service';
import { TurabiTitleStrategy } from '../../../common/services/turabi-title.strategy';
import { ToastService } from '../../../common/components/toast/toast.service';
import { getApiMessage } from '../../../common/utils/api-message';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, output, signal, type OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { profileRouteForRole } from '../../../common/utils/account-route';
import { ClickOutsideDirective } from '../../../common/directives/click-outside.directive';
import { NotificationBellComponent } from '../../notifications/notification-bell/notification-bell.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, NotificationBellComponent, ClickOutsideDirective],
  host: {
    '(document:keydown.escape)': 'dismissOpenMenu($event)',
  },
  templateUrl: './dashboard-header.component.html',
  styleUrl: './dashboard-header.component.css',
})
export class HeaderComponent implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  dismissOpenMenu(event: Event): void {
    if (event.defaultPrevented || this.host.ownerDocument.querySelector('dialog:modal')) return;

    for (const menu of this.openMenus()) {
      menu.open = false;
      if (menu.contains(this.host.ownerDocument.activeElement)) menu.querySelector('summary')?.focus();
    }
  }

  private openMenus(): NodeListOf<HTMLDetailsElement> {
    return this.host.querySelectorAll<HTMLDetailsElement>('.account-menu[open], .notification-bell[open]');
  }

  readonly menuOpen = input(false);
  readonly menuToggle = output<void>();

  focusMenu(): void {
    this.host.querySelector<HTMLButtonElement>('.menu-toggle')?.focus();
  }
  private readonly profiles = inject(ProfileStore);
  private readonly notifications = inject(NotificationStateService);
  private readonly liveOrders = inject(LiveOrdersService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(AuthSessionService);
  private readonly accountService = inject(AccountService);
  private readonly refresh = inject(SessionRefreshService);
  private readonly toast = inject(ToastService);

  readonly pageTitle = inject(TurabiTitleStrategy).pageTitle;
  readonly profile = this.profiles.profile;
  readonly profileImageUrl = this.profiles.profileImageUrl;
  readonly isSigningOut = signal(false);
  readonly errorMessage = signal('');

  get profileRoute(): string {
    return profileRouteForRole(this.profile()?.role ?? '');
  }

  get initials(): string {
    const name = this.profile()?.fullName ?? '';
    return name.trim().split(/\s+/).slice(0, 2)
      .map(part => Array.from(part)[0]?.toUpperCase() ?? '').join('');
  }

  ngOnInit(): void {
    this.profiles.load().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.liveOrders.start();
        this.notifications.start();
      },
      error: error => this.errorMessage.set(getApiMessage(error, 'Unable to load your account.')),
    });
  }

  profileImageFailed(url: string): void {
    this.profiles.profileImageFailed(url);
  }

  async signOut(): Promise<void> {
    if (this.isSigningOut()) return;

    const accessToken = this.session.getAccessToken();
    const refreshToken = this.session.getRefreshToken();
    if (!accessToken || !refreshToken) {
      this.finishSignOut();
      return;
    }

    const sessionVersion = this.session.sessionVersion;
    this.isSigningOut.set(true);
    this.errorMessage.set('');

    try {
      const response = await this.revokeSession(accessToken, refreshToken, sessionVersion);
      if (sessionVersion !== this.session.sessionVersion || !response) return;

      if (response.success) this.finishSignOut();
      else void this.toast.fromTemplate('error', 'UI_SIGN_OUT_FAILED');
    } catch {
      if (sessionVersion === this.session.sessionVersion) {
        void this.toast.fromTemplate('error', 'UI_SIGN_OUT_FAILED');
      }
    } finally {
      this.isSigningOut.set(false);
    }
  }

  private async revokeSession(accessToken: string, refreshToken: string, sessionVersion: number) {
    try {
      return await firstValueFrom(
        this.accountService.logout(refreshToken).pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: null },
      );
    } catch (error) {
      // Logout needs the rotated refresh token as well as the new access token.
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 ||
          this.session.sessionVersion !== sessionVersion) throw error;

      const token = await firstValueFrom(
        this.refresh.refresh(accessToken).pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: null },
      );
      const currentRefreshToken = this.session.getRefreshToken();
      if (!token || this.session.sessionVersion !== sessionVersion) return null;
      if (!currentRefreshToken) throw error;
      return firstValueFrom(
        this.accountService.logout(currentRefreshToken, token).pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: null },
      );
    }
  }

  private finishSignOut(): void {
    this.toast.fromTemplate('success', 'UI_SIGNED_OUT');
    this.session.endSession();
  }
}

