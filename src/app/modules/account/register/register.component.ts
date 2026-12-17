import { HttpErrorResponse } from '@angular/common/http';
import { ToastService } from '../../../common/components/toast/toast.service';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, timeout } from 'rxjs';

import { AccountService } from '../services/account.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrls: ['../styles/auth-page.css'],
})
export class RegisterComponent {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);
  private readonly accountService = inject(AccountService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly registerForm = new FormGroup({
    fullName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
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
  isSubmitting = false;



  get fullName() {
    return this.registerForm.controls.fullName;
  }

  get email() {
    return this.registerForm.controls.email;
  }

  get password() {
    return this.registerForm.controls.password;
  }

  onSubmit(): void {
    if (this.isSubmitting) {
      return;
    }



    this.fullName.setValue(this.fullName.value.trim());
    this.email.setValue(this.email.value.trim());

    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    const request = this.registerForm.getRawValue();
    this.isSubmitting = true;

    this.accountService.register(request)
      .pipe(
        timeout(15000),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSubmitting = false;
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          if (response?.success !== true) {
            this.toast.error('UI_REGISTER_FAILED');
            return;
          }
          this.registerForm.reset();
          this.showPassword = false;
          void this.router.navigateByUrl('/account/login', { replaceUrl: true })
            .then(navigated => {
              if (navigated) {
                this.toast.success('UI_REGISTERED');
              } else {
                this.toast.warning('UI_REGISTER_SIGN_IN');
              }
            })
            .catch(() => {
              this.toast.warning('UI_REGISTER_SIGN_IN');
            });
        },
        error: (error: unknown) => {
          const code = error instanceof HttpErrorResponse && error.status === 400
            ? error.error?.notificationCode : undefined;
          const allowed = ['UI_REGISTER_REQUIRED', 'UI_EMAIL_TAKEN'];
          this.toast.error(allowed.includes(code) ? code : 'UI_REGISTER_FAILED');
        },
      });
  }
}