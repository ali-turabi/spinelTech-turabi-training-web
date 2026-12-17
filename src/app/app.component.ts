import { ToastContainerComponent } from './common/components/toast-container/toast-container.component';
import { SystemHubService } from './common/services/system-hub.service';
import { FooterComponent } from './modules/dashboard/footer/footer.component';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastService } from './common/components/toast/toast.service';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, DestroyRef, effect, inject, signal, type OnInit } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterOutlet,
} from '@angular/router';
import { EMPTY, catchError, filter, finalize, map, startWith, switchMap, throwError } from 'rxjs';

import { SessionRefreshService } from './common/services/session-refresh.service';
import { AuthSessionService } from './common/services/auth-session.service';
import { TurabiTitleStrategy } from './common/services/turabi-title.strategy';
import { getApiMessage } from './common/utils/api-message';
import { AccountService } from './modules/account/services/account.service';
import { ProfileStore } from './common/services/profile-store.service';
import { NotificationStateService } from './modules/notifications/services/notification-state.service';
import { LiveOrdersService } from './modules/orders/services/live-orders.service';
import { HeaderComponent } from './modules/dashboard/dashboard-header/dashboard-header.component';
import { SidebarComponent } from './modules/dashboard/dashboard-nav/dashboard-nav.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, ToastContainerComponent, SidebarComponent, HeaderComponent, FooterComponent],
  templateUrl: './app.component.html',
  providers: [LiveOrdersService, NotificationStateService],
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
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
  readonly menuOpen = signal(false);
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
      map(() => {
        this.menuOpen.set(false);
        let page = this.route.snapshot;
        while (page.firstChild) page = page.firstChild;
        return page;
      }),
    ),
    { initialValue: null },
  );

  readonly authenticatedPage = computed(() => this.activePage()?.data['authenticatedLayout'] === true);
  readonly pageTitle = computed(() => this.activePage()?.title ?? 'Dashboard');

  constructor() {
    inject(SystemHubService);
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
    this.session.sessionChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.liveOrders.reset();
      this.notifications.reset();
      this.errorMessage = '';
      this.menuOpen.set(false);
      this.isSigningOut = false;
    });

    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      switchMap(() => this.authenticatedPage() ? this.profiles.load().pipe(
        catchError(error => {
          this.errorMessage = getApiMessage(error, 'Unable to load your account.');
          this.changeDetector.markForCheck();
          return EMPTY;
        }),
      ) : EMPTY),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(profile => {
      this.liveOrders.start();
      this.notifications.start(profile.role === 'Customer');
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

          this.toast.fromTemplate('error', 'UI_SIGN_OUT_FAILED');
        },
        error: () => {
          if (this.session.sessionVersion === sessionVersion) {
            this.toast.fromTemplate('error', 'UI_SIGN_OUT_FAILED');
          }
        },
      });
  }

  private finishSignOut(): void {
    this.toast.fromTemplate('success', 'UI_SIGNED_OUT');
    this.session.endSession();
  }
}

