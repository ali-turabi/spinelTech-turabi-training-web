import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, defaultIfEmpty, map, of } from 'rxjs';

import { ProfileStore } from '../services/profile-store.service';
import { AuthSessionService } from '../services/auth-session.service';
import { roleDashboardRoute } from '../utils/role-dashboard-route';

export const roleGuard: CanActivateFn = (route) => {
  const profiles = inject(ProfileStore);
  const session = inject(AuthSessionService);
  const router = inject(Router);

  const loginRoute = router.createUrlTree(['/account/login']);

  if (!session.getAccessToken()) {
    return loginRoute;
  }

  return profiles.load().pipe(
    map(({ role }) => {
      if (role === route.data['role']) {
        return true;
      }

      return router.parseUrl(roleDashboardRoute(role));
    }),
    defaultIfEmpty(loginRoute),
    catchError(() => of(loginRoute)),
  );
};
