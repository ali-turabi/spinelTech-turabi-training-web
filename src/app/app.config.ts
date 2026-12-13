import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { type ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, TitleStrategy, withViewTransitions } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './common/interceptors/auth.interceptor';

import { TurabiTitleStrategy } from './common/services/turabi-title.strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withViewTransitions({
      skipInitialTransition: true,
      onViewTransitionCreated: ({ transition, from, to }) => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
            from.firstChild?.routeConfig === to.firstChild?.routeConfig &&
            from.firstChild?.firstChild?.routeConfig === to.firstChild?.firstChild?.routeConfig) {
          void transition.ready.catch(() => {});
          transition.skipTransition();
        }
      },
    })),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: TitleStrategy, useExisting: TurabiTitleStrategy },
  ],
};


