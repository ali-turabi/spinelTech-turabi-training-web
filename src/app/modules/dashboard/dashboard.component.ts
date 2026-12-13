import { ToastService } from '../../common/components/toast/toast.service';
import { Component, computed, DestroyRef, effect, inject, type OnInit } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterOutlet,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { filter, finalize, map, startWith } from 'rxjs';

import { ProfileImageStateService } from '../../common/services/profile-image-state.service';
import { AuthSessionService } from '../../common/services/auth-session.service';
import { TurabiTitleStrategy } from '../../common/services/turabi-title.strategy';
import { getApiMessage } from '../../common/utils/api-message';
import { AccountService } from '../account/services/account.service';
import { ProfileStore } from '../../common/services/profile-store.service';
import { AdminHubService } from '../../common/services/admin-hub.service';
import { NotificationStateService } from '../notifications/services/notification-state.service';
import { LiveOrdersService } from '../orders/services/live-orders.service';
import { DashboardHeaderComponent } from './dashboard-header/dashboard-header.component';
import { DashboardNavComponent } from './dashboard-nav/dashboard-nav.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DashboardNavComponent, DashboardHeaderComponent],
  templateUrl: './dashboard.component.html',
  providers: [AdminHubService, LiveOrdersService, NotificationStateService, ProfileImageStateService],
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  private readonly toast = inject(ToastService);
  private readonly accountService = inject(AccountService);
  private readonly profiles = inject(ProfileStore);
  private readonly session = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private readonly notifications = inject(NotificationStateService);
  readonly liveOrders = inject(LiveOrdersService);

  readonly profileImage = inject(ProfileImageStateService);

  get fullName(): string { return this.profiles.profile()?.fullName ?? ''; }
  get role(): string {
    const profileRole = this.profiles.profile()?.role;
    if (profileRole) return profileRole;

    const routeRole = this.activePage()?.data['role'];
    return routeRole === 'Admin' || routeRole === 'Customer' ? routeRole : '';
  }
  isSigningOut = false;
  errorMessage = '';

  private readonly activePage = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.route.snapshot.firstChild),
    ),
    { initialValue: null },
  );

  readonly pageTitle = computed(() => this.activePage()?.title ?? 'Dashboard');
  readonly isAdminPage = computed(() =>
    this.activePage()?.data['role'] === 'Admin' || this.role.trim().toUpperCase() === 'ADMIN');

  constructor() {
    const title = inject(TurabiTitleStrategy);
    effect(() => title.setUnreadOrders(this.liveOrders.unreadCount()));
    this.destroyRef.onDestroy(() => title.setUnreadOrders(0));
  }

  get initials(): string {
    return this.fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => Array.from(part)[0]?.toUpperCase() ?? '')
      .join('');
  }

  ngOnInit(): void {
    this.profiles.load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: profile => {
          if (profile.hasProfileImage) this.profileImage.refresh();
          if (this.role === 'Admin') {
            this.liveOrders.start();
          }
          if (this.role === 'Admin' || this.role === 'Customer') {
            this.notifications.start(this.role === 'Customer');
          }
        },
        error: (error: unknown) => {
          this.errorMessage = getApiMessage(error, 'Unable to load your account.');
        },
      });
  }

  signOut(): void {
    if (this.isSigningOut) {
      return;
    }

    const refreshToken = this.session.getRefreshToken();

    if (!refreshToken) {
      this.finishSignOut();
      return;
    }

    const sessionVersion = this.session.sessionVersion;
    this.errorMessage = '';
    this.isSigningOut = true;

    this.accountService.logout(refreshToken)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSigningOut = false;
        }),
      )
      .subscribe({
        next: (response) => {
          if (this.session.sessionVersion !== sessionVersion) {
            return;
          }

          if (response?.success === true) {
            this.finishSignOut();
            return;
          }

          this.toast.error('Sign out failed', getApiMessage(response, 'Unable to sign out.'));
        },
        error: (error: unknown) => {
          if (this.session.sessionVersion === sessionVersion) {
            this.toast.error('Sign out failed', getApiMessage(error, 'Unable to sign out. Try again.'));
          }
        },
      });
  }

  private finishSignOut(): void {
    this.toast.success('Signed out', 'You have been signed out.');
    this.profileImage.clear();
    this.session.endSession();
  }
}
