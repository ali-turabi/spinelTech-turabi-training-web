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
import { EMPTY, catchError, finalize, map, switchMap, throwError, timeout, TimeoutError } from 'rxjs';
import { AuthSessionService } from '../../../common/services/auth-session.service';
import { ProfileStore } from '../../../common/services/profile-store.service';
import { getApiMessage } from '../../../common/utils/api-message';
import { roleDashboardRoute } from '../../../common/utils/role-dashboard-route';
import { AccountService } from '../services/account.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
  styleUrls: ['../styles/auth-page.css'],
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
        next: profile => {
          void this.router.navigateByUrl(roleDashboardRoute(profile.role), { replaceUrl: true })
            .then(navigated => {
              if (!navigated) {
                this.isRedirecting.set(false);
                this.toast.error('Sign in', 'Unable to open your dashboard. Please try again.');
              }
            })
            .catch((error: unknown) => {
              this.isRedirecting.set(false);
              this.toast.error('Sign in', getApiMessage(error, 'Unable to open your dashboard.'));
            });
        },
        error: (error: unknown) => {
          this.isRedirecting.set(false);
          if (this.authSession.getAccessToken()) {
            this.toast.warning(
              'Session check',
              getApiMessage(error, 'Unable to verify your session. Sign in again to continue.'),
            );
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
            this.toast.error('Sign in', getApiMessage(
              response,
              'Unable to start the session. Please sign in again.',
            ));
            return EMPTY;
          }

          this.authSession.setTokens(accessToken, refreshToken);
          return this.profiles.reload().pipe(
            map(profile => ({ profile, response })),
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
        next: ({ profile, response }) => {
          void this.router.navigateByUrl(roleDashboardRoute(profile.role), { replaceUrl: true })
            .then(navigated => {
              if (navigated) {
                this.toast.success('Sign in', getApiMessage(response, 'Signed in successfully.'));
              } else {
                this.toast.error('Sign in', 'Unable to open your dashboard. Please try again.');
              }
            })
            .catch((error: unknown) => {
              this.toast.error('Sign in', getApiMessage(error, 'Unable to open your dashboard.'));
            });
        },
        error: (error: unknown) => {
          if (error instanceof TimeoutError || (error instanceof HttpErrorResponse && error.status === 0)) {
            this.toast.error('Sign in', 'The sign-in server is unavailable. Try again in a moment.');
            return;
          }

          this.toast.error('Sign in', getApiMessage(
            error,
            'Unable to sign in. Please try again.',
          ));
        },
      });
  }
}


