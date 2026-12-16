import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { catchError, defaultIfEmpty, map, of } from 'rxjs';

import { AuthSessionService } from '../services/auth-session.service';
import { ProfileStore } from '../services/profile-store.service';
import { ToastService } from '../components/toast/toast.service';
import { roleDashboardRoute } from '../utils/role-dashboard-route';
import { getApiMessage } from '../utils/api-message';

export const dashboardRedirectGuard: CanActivateFn = () => {
  const session = inject(AuthSessionService);
  const profiles = inject(ProfileStore);
  const router = inject(Router);
  const toast = inject(ToastService);

  const loginRoute = router.createUrlTree(['/account/login']);

  if (!session.getAccessToken()) {
    return loginRoute;
  }

  return profiles.load().pipe(
    map(profile =>
      router.parseUrl(roleDashboardRoute(profile.role))
    ),
    defaultIfEmpty(loginRoute),
    catchError((error: unknown) => {
      toast.warning(
        'Session check',
        getApiMessage(
          error,
          'Unable to verify your session. Sign in again to continue.'
        )
      );

      return of(loginRoute);
    })
  );
};