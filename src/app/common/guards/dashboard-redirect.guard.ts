import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { ToastService } from '../components/toast/toast.service';
import { AuthSessionService } from '../services/auth-session.service';
import { ProfileStore } from '../services/profile-store.service';
import { getApiMessage } from '../utils/api-message';
import { roleDashboardRoute } from '../utils/role-dashboard-route';

export const dashboardRedirectGuard: CanActivateFn = () => {
  const session = inject(AuthSessionService);
  const profiles = inject(ProfileStore);
  const router = inject(Router);
  const toast = inject(ToastService);

  if (!session.getAccessToken()) {
    return router.createUrlTree(['/account/login']);
  }

  return profiles.load().pipe(
    map(profile => router.parseUrl(roleDashboardRoute(profile.role))),
    catchError((error: unknown) => {
      toast.warning(
        'Session check',
        getApiMessage(error, 'Unable to verify your session. Sign in again to continue.'),
      );
      return of(router.createUrlTree(['/account/login']));
    }),
  );
};
