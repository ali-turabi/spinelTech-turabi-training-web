import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { firstValueFrom, isObservable, of } from 'rxjs';

import { ToastService } from '../components/toast/toast.service';
import { AuthSessionService } from '../services/auth-session.service';
import { ProfileStore } from '../services/profile-store.service';
import { dashboardRedirectGuard } from './dashboard-redirect.guard';

describe('dashboardRedirectGuard', () => {
  let hasToken: boolean;
  let role: 'Admin' | 'Customer';
  let profiles: { load: jasmine.Spy };
  let router: Router;

  beforeEach(() => {
    hasToken = true;
    role = 'Admin';
    profiles = { load: jasmine.createSpy().and.callFake(() => of({ role })) };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthSessionService, useValue: { getAccessToken: () => hasToken } },
        { provide: ProfileStore, useValue: profiles },
        { provide: ToastService, useValue: { warning: jasmine.createSpy() } },
      ],
    });

    router = TestBed.inject(Router);
  });

  async function redirectUrl(): Promise<string> {
    const result = TestBed.runInInjectionContext(() =>
      dashboardRedirectGuard({} as never, {} as never),
    );
    const destination = isObservable(result) ? await firstValueFrom(result) : await result;
    if (!(destination instanceof UrlTree)) throw new Error('Expected a redirect URL.');
    return router.serializeUrl(destination);
  }

  it('sends an Admin to the existing admin landing route', async () => {
    role = 'Admin';

    expect(await redirectUrl()).toBe('/admin/orders');
  });

  it('sends a Customer to the customer catalog', async () => {
    role = 'Customer';

    expect(await redirectUrl()).toBe('/shop/catalog');
  });

  it('sends a signed-out visitor to Login without loading a profile', async () => {
    hasToken = false;

    expect(await redirectUrl()).toBe('/account/login');
    expect(profiles.load).not.toHaveBeenCalled();
  });
});
