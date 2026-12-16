import { HttpErrorResponse } from '@angular/common/http';
import { ToastService } from '../../../common/components/toast/toast.service';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, DestroyRef, effect, inject, type OnInit } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterOutlet,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import { catchError, filter, finalize, map, startWith, switchMap, throwError } from 'rxjs';

import { SessionRefreshService } from '../../../common/services/session-refresh.service';
import { AuthSessionService } from '../../../common/services/auth-session.service';
import { TurabiTitleStrategy } from '../../../common/services/turabi-title.strategy';
import { getApiMessage } from '../../../common/utils/api-message';
import { AccountService } from '../../account/services/account.service';
import { ProfileStore } from '../../../common/services/profile-store.service';
import { NotificationStateService } from '../../notifications/services/notification-state.service';
import { LiveOrdersService } from '../../orders/services/live-orders.service';
import { DashboardHeaderComponent } from '../dashboard-header/dashboard-header.component';
import { DashboardNavComponent } from '../dashboard-nav/dashboard-nav.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DashboardNavComponent, DashboardHeaderComponent],
  templateUrl: './dashboard.component.html',
  providers: [LiveOrdersService, NotificationStateService],
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);
  private readonly accountService = inject(AccountService);
  private readonly profiles = inject(ProfileStore);
  private readonly session = inject(AuthSessionService);
  private readonly refresh = inject(SessionRefreshService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  private readonly notifications = inject(NotificationStateService);
  readonly liveOrders = inject(LiveOrdersService);

  readonly profileImageUrl = this.profiles.profileImageUrl;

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
        next: () => {
          if (this.role === 'Admin' || this.role === 'Customer') {
            this.liveOrders.start();
            this.notifications.start(this.role === 'Customer');
          }
        },
        error: (error: unknown) => {
          this.errorMessage = getApiMessage(error, 'Unable to load your account.');
          this.changeDetector.markForCheck();
        },
      });
  }

  profileImageFailed(url: string): void {
    this.profiles.profileImageFailed(url);
  }

  signOut(): void {
    if (this.isSigningOut) {
      return;
    }

    const refreshToken = this.session.getRefreshToken();

    const accessToken = this.session.getAccessToken();
    if (!refreshToken || !accessToken) {
      this.finishSignOut();
      return;
    }

    const sessionVersion = this.session.sessionVersion;
    this.errorMessage = '';
    this.isSigningOut = true;

    this.accountService.logout(refreshToken)
      .pipe(
        catchError((error: unknown) => {
          if (!(error instanceof HttpErrorResponse) || error.status !== 401 ||
              this.session.sessionVersion !== sessionVersion) return throwError(() => error);

          return this.refresh.refresh(accessToken).pipe(switchMap(token => {
            const currentRefreshToken = this.session.getRefreshToken();
            return currentRefreshToken
              ? this.accountService.logout(currentRefreshToken, token)
              : throwError(() => error);
          }));
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSigningOut = false;
          this.changeDetector.markForCheck();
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
    this.session.endSession();
  }
}
