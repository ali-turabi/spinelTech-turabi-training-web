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

import { getApiMessage } from '../../../common/utils/api-message';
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
            this.toast.error('Registration failed', getApiMessage(response, 'Unable to create the account.'));
            return;
          }
          const successMessage = getApiMessage(response, 'Account created. You can now sign in.');
          this.registerForm.reset();
          this.showPassword = false;
          void this.router.navigateByUrl('/account/login', { replaceUrl: true })
            .then(navigated => {
              if (navigated) {
                this.toast.success('Account created', successMessage);
              } else {
                this.toast.warning('Account created', 'Your account is ready. Sign in to continue.');
              }
            })
            .catch(() => {
              this.toast.warning('Account created', 'Your account is ready. Open Sign in to continue.');
            });
        },
        error: (error: unknown) => {
          this.toast.error('Registration', getApiMessage(
            error,
            'Unable to create the account. Check the details and try again.',
          ));
        },
      });
  }
}