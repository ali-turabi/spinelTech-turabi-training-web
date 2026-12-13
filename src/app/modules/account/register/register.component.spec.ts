import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ToastService } from '../../../common/components/toast/toast.service';
import { AccountService } from '../services/account.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let component: RegisterComponent;
  let router: Router;
  let account: { register: jasmine.Spy };
  let toast: { success: jasmine.Spy; error: jasmine.Spy; warning: jasmine.Spy };

  beforeEach(async () => {
    account = {
      register: jasmine.createSpy().and.returnValue(of({
        success: true,
        message: 'Account created.',
      })),
    };
    toast = {
      success: jasmine.createSpy(),
      error: jasmine.createSpy(),
      warning: jasmine.createSpy(),
    };

    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        { provide: AccountService, useValue: account },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.returnValue(Promise.resolve(true));
    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function enterValidRegistration(): void {
    component.registerForm.setValue({
      fullName: 'Alex Driver',
      email: 'alex@example.com',
      password: 'valid-password',
    });
  }

  it('does not send an invalid registration form', () => {
    component.onSubmit();

    expect(account.register).not.toHaveBeenCalled();
    expect(component.registerForm.touched).toBeTrue();
  });

  it('creates the account and returns to Login without authenticating automatically', async () => {
    enterValidRegistration();

    component.onSubmit();
    await fixture.whenStable();

    expect(account.register).toHaveBeenCalledWith({
      fullName: 'Alex Driver',
      email: 'alex@example.com',
      password: 'valid-password',
    });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/account/login', { replaceUrl: true });
    expect(toast.success).toHaveBeenCalledWith('Account created', 'Account created.');
    expect(component.registerForm.value).toEqual({ fullName: '', email: '', password: '' });
  });

  it('shows duplicate-email and server validation errors', () => {
    account.register.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409,
      error: { message: 'Email is already registered.' },
    })));
    enterValidRegistration();

    component.onSubmit();

    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Registration', 'Email is already registered.');
  });
});
