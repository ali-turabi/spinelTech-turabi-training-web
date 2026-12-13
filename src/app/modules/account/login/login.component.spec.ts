import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { ToastService } from '../../../common/components/toast/toast.service';
import { AuthSessionService } from '../../../common/services/auth-session.service';
import { ProfileStore } from '../../../common/services/profile-store.service';
import { AccountService } from '../services/account.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: LoginComponent;
  let router: Router;
  let account: { login: jasmine.Spy };
  let session: { getAccessToken: jasmine.Spy; setTokens: jasmine.Spy; clearTokens: jasmine.Spy };
  let profiles: { load: jasmine.Spy; reload: jasmine.Spy };
  let toast: { success: jasmine.Spy; error: jasmine.Spy; warning: jasmine.Spy };

  beforeEach(async () => {
    account = { login: jasmine.createSpy().and.returnValue(of({
      success: true,
      data: { accessToken: 'access-token', refreshToken: 'refresh-token' },
    })) };
    session = {
      getAccessToken: jasmine.createSpy().and.returnValue(null),
      setTokens: jasmine.createSpy(),
      clearTokens: jasmine.createSpy(),
    };
    profiles = {
      load: jasmine.createSpy().and.returnValue(of({ role: 'Admin' })),
      reload: jasmine.createSpy().and.returnValue(of({ role: 'Admin' })),
    };
    toast = {
      success: jasmine.createSpy(),
      error: jasmine.createSpy(),
      warning: jasmine.createSpy(),
    };

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: AccountService, useValue: account },
        { provide: AuthSessionService, useValue: session },
        { provide: ProfileStore, useValue: profiles },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.returnValue(Promise.resolve(true));
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function enterCredentials(): void {
    component.loginForm.setValue({ email: 'driver@example.com', password: 'valid-password' });
  }

  it('initializes the session and navigates an Admin to the admin landing route', async () => {
    profiles.reload.and.returnValue(of({ role: 'Admin' }));
    enterCredentials();

    component.onSubmit();
    await fixture.whenStable();

    expect(session.setTokens).toHaveBeenCalledWith('access-token', 'refresh-token');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin/orders', { replaceUrl: true });
    expect(toast.success).toHaveBeenCalled();
  });

  it('navigates a Customer to the customer landing route', async () => {
    profiles.reload.and.returnValue(of({ role: 'Customer' }));
    enterCredentials();

    component.onSubmit();
    await fixture.whenStable();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/shop/catalog', { replaceUrl: true });
  });

  it('rejects successful-looking responses that contain no usable tokens', () => {
    account.login.and.returnValue(of({ success: true, data: { accessToken: '', refreshToken: '' } }));
    enterCredentials();

    component.onSubmit();

    expect(session.setTokens).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });

  it('clears an incomplete session when profile initialization fails', () => {
    profiles.reload.and.returnValue(throwError(() => new Error('Profile unavailable')));
    enterCredentials();

    component.onSubmit();

    expect(session.clearTokens).toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });

  it('keeps the user on Login and shows the server error for invalid credentials', () => {
    account.login.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 401,
      error: { message: 'Invalid email or password.' },
    })));
    enterCredentials();

    component.onSubmit();

    expect(session.setTokens).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Sign in', 'Invalid email or password.');
  });

  it('redirects an already-authenticated Admin away from Login', async () => {
    session.getAccessToken.and.returnValue('existing-token');
    profiles.load.and.returnValue(of({ role: 'Admin' }));

    component.ngOnInit();
    await fixture.whenStable();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin/orders', { replaceUrl: true });
  });
});
