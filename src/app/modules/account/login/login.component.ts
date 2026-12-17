import { ToastService } from '../../../common/components/toast/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, type OnInit } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, finalize, switchMap, throwError, timeout, TimeoutError } from 'rxjs';
import { AuthSessionService } from '../../../common/services/auth-session.service';
import { ProfileStore, type UserProfile } from '../../../common/services/profile-store.service';
import { roleDashboardRoute } from '../../../common/utils/role-dashboard-route';
import { AccountService } from '../services/account.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent implements OnInit {
  private readonly toast = inject(ToastService);
  private readonly accountService = inject(AccountService);
  private readonly authSession = inject(AuthSessionService);
  private readonly profiles = inject(ProfileStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  
  
  

  readonly loginForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  showPassword = false;
  readonly isSubmitting = signal(false);
  readonly isRedirecting = signal(false);

  ngOnInit(): void {
    if (!this.authSession.getAccessToken()) return;

    this.isRedirecting.set(true);
    this.profiles.load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: profile => void this.openDashboard(profile),
        error: () => {
          this.isRedirecting.set(false);
          if (this.authSession.getAccessToken()) {
            this.toast.fromTemplate('warning', 'UI_SESSION_CHECK_FAILED');
          }
        },
      });
  }



  get email() {
    return this.loginForm.controls.email;
  }

  get password() {
    return this.loginForm.controls.password;
  }

  onSubmit(): void {
    if (this.isSubmitting() || this.isRedirecting()) {
      return;
    }



    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    const request = this.loginForm.getRawValue();
    this.isSubmitting.set(true);

    this.accountService.login(request)
      .pipe(
        timeout(15000),
        switchMap(response => {
          const accessToken = response?.data?.accessToken;
          const refreshToken = response?.data?.refreshToken;

          if (
            response?.success !== true ||
            typeof accessToken !== 'string' ||
            !accessToken.trim() ||
            typeof refreshToken !== 'string' ||
            !refreshToken.trim()
          ) {
            this.toast.fromTemplate('error', 'UI_SESSION_START_FAILED');
            return EMPTY;
          }

          this.authSession.setTokens(accessToken, refreshToken);
          return this.profiles.load().pipe(
            catchError((error: unknown) => {
              this.authSession.clearTokens();
              return throwError(() => error);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSubmitting.set(false);
        }),
      )
      .subscribe({
        next: profile => void this.openDashboard(profile, true),
        error: (error: unknown) => {
          if (error instanceof TimeoutError || (error instanceof HttpErrorResponse && error.status === 0)) {
            this.toast.fromTemplate('error', 'UI_SIGN_IN_UNAVAILABLE');
            return;
          }

          const code = error instanceof HttpErrorResponse && error.status === 400
            ? error.error?.notificationCode : undefined;
          const allowed = ['UI_LOGIN_REQUIRED', 'UI_LOGIN_INVALID', 'UI_ACCOUNT_INACTIVE', 'UI_ACCOUNT_CHANGED'];
          this.toast.fromTemplate('error', allowed.includes(code) ? code : 'UI_SIGN_IN_FAILED');
        },
      });
  }

  private async openDashboard(profile: UserProfile, signedIn = false): Promise<void> {
    this.isRedirecting.set(true);
    try {
      const navigated = await this.router.navigateByUrl(roleDashboardRoute(profile.role), { replaceUrl: true });
      if (navigated) {
        if (signedIn) this.toast.fromTemplate('success', 'UI_SIGNED_IN');
        return;
      }
    } catch {
      // Navigation can reject if a route fails to load.
    } finally {
      this.isRedirecting.set(false);
    }
    this.toast.fromTemplate('error', 'UI_DASHBOARD_FAILED');
  }
}
