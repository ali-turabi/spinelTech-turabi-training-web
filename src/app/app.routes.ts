import type { Routes } from '@angular/router';

import { authGuard } from './common/guards/auth.guard';
import { dashboardRedirectGuard } from './common/guards/dashboard-redirect.guard';
import { roleGuard } from './common/guards/role.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'account/login',
  },
  {
    path: 'dashboard',
    pathMatch: 'full',
    canActivate: [dashboardRedirectGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: '/shop/catalog',
      },
    ],
  },
  {
    path: '',
    loadComponent: () =>
      import('./modules/dashboard/dashboard.component')
        .then(m => m.DashboardComponent),
    children: [
      {
        path: 'admin/accounts',
        title: 'Accounts',
        canActivate: [roleGuard],
        data: { role: 'Admin' },
        loadComponent: () =>
          import('./modules/admin-accounts/admin-accounts.component').then(m => m.AdminAccountsComponent),
      },
      {
        path: 'admin/notifications',
        title: 'Notifications',
        canActivate: [roleGuard],
        data: { role: 'Admin' },
        loadComponent: () =>
          import('./modules/notifications/notifications.component').then(m => m.NotificationsComponent),
      },

      {
        path: 'admin/orders',
        title: 'Orders',
        canActivate: [roleGuard],
        data: { role: 'Admin' },
        loadComponent: () =>
          import('./modules/orders/orders.component')
            .then(m => m.OrdersComponent),
      },
      {
        path: 'admin/products',
        title: 'Products',
        canActivate: [roleGuard],
        data: { role: 'Admin' },
        loadComponent: () =>
          import('./modules/products/products.component')
            .then(m => m.ProductsComponent),
      },
      {
        path: 'admin/categories',
        title: 'Categories',
        canActivate: [roleGuard],
        data: { role: 'Admin' },
        loadComponent: () =>
          import('./modules/categories/categories.component')
            .then(m => m.CategoriesComponent),
      },
      {
        path: 'shop/cart',
        title: 'Shopping Cart',
        canActivate: [roleGuard],
        data: { role: 'Customer' },
        loadComponent: () =>
          import('./modules/catalog/cart.component').then(m => m.CartComponent),
      },
      {
        path: 'shop/orders',
        title: 'Order History',
        canActivate: [roleGuard],
        data: { role: 'Customer' },
        loadComponent: () =>
          import('./modules/catalog/customer-orders.component').then(m => m.CustomerOrdersComponent),
      },
      {
        path: 'shop/notifications',
        title: 'Notifications',
        canActivate: [roleGuard],
        data: { role: 'Customer' },
        loadComponent: () =>
          import('./modules/notifications/notifications.component').then(m => m.NotificationsComponent),
      },
      {
        path: 'shop/catalog',
        title: 'Shop',
        canActivate: [roleGuard],
        data: { role: 'Customer' },
        loadComponent: () =>
          import('./modules/catalog/catalog.component')
            .then(m => m.CatalogComponent),
      },
      {
        path: 'admin/sessions',
        title: 'Session Management',
        canActivate: [roleGuard],
        data: { role: 'Admin' },
        loadComponent: () => import('./modules/account/sessions/sessions.component').then(m => m.SessionsComponent),
      },
      {
        path: 'admin/profile',
        title: 'My profile',
        canActivate: [roleGuard],
        data: { role: 'Admin' },
        loadComponent: () =>
          import('./modules/account/profile/profile.component')
            .then(m => m.ProfileComponent),
      },
      {
        path: 'account/sessions',
        title: 'Session Management',
        canActivate: [authGuard],
        loadComponent: () => import('./modules/account/sessions/sessions.component').then(m => m.SessionsComponent),
      },
      {
        path: 'account/profile',
        title: 'My profile',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./modules/account/profile/profile.component')
            .then(m => m.ProfileComponent),
      },
      {
  path: 'admin/system-lookups',
  title: 'System lookups',
  canActivate: [roleGuard],
  data: { role: 'Admin' },
  loadComponent: () =>
    import('./modules/system-lookups/system-lookups.component')
      .then(m => m.SystemLookupsComponent),
},
    ],
  },
  {
    path: 'account',
    loadChildren: () =>
      import('./modules/account/account-routing.module')
        .then(m => m.accountRoutes),
  },
  {
    path: '**',
    loadComponent: () =>
      import('./modules/not-found/not-found.component')
        .then(m => m.NotFoundComponent),
  },
];
