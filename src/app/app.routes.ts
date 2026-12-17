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
    canActivate: [dashboardRedirectGuard],
    children: [],
  },
  {
    path: '',
    loadComponent: () =>
      import('./modules/dashboard/dashboard/dashboard.component')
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
          import('./modules/notifications/notifications/notifications.component').then(m => m.NotificationsComponent),
      },

      {
        path: 'admin/orders',
        title: 'Orders',
        canActivate: [roleGuard],
        data: { role: 'Admin' },
        loadComponent: () =>
          import('./modules/orders/orders/orders.component')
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
          import('./modules/catalog/cart/cart.component').then(m => m.CartComponent),
      },
      {
        path: 'shop/orders',
        title: 'Order History',
        canActivate: [roleGuard],
        data: { role: 'Customer' },
        loadComponent: () =>
          import('./modules/catalog/customer-orders/customer-orders.component').then(m => m.CustomerOrdersComponent),
      },
      {
        path: 'shop/notifications',
        title: 'Notifications',
        canActivate: [roleGuard],
        data: { role: 'Customer' },
        loadComponent: () =>
          import('./modules/notifications/notifications/notifications.component').then(m => m.NotificationsComponent),
      },
      {
        path: 'shop/catalog',
        title: 'Shop',
        canActivate: [roleGuard],
        data: { role: 'Customer' },
        loadComponent: () =>
          import('./modules/catalog/catalog/catalog.component')
            .then(m => m.CatalogComponent),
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
    path: 'account/login',
    loadComponent: () => import('./modules/account/login/login.component').then(m => m.LoginComponent),
  },
  {
    path: 'account/register',
    loadComponent: () => import('./modules/account/register/register.component').then(m => m.RegisterComponent),
  },
  {
    path: '**',
    loadComponent: () =>
      import('./modules/not-found/not-found.component')
        .then(m => m.NotFoundComponent),
  },
];
