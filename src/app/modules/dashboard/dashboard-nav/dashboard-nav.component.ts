import { Component, computed, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { accountRouteForRole } from '../../../common/utils/account-route';

interface NavItem {
  label: string;
  icon: string;
  path?: string;
}

@Component({
  selector: 'app-dashboard-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <aside class="sidebar" [class.admin-sidebar]="role().trim().toUpperCase() === 'ADMIN'">
      <a class="brand" [routerLink]="role().trim().toUpperCase() === 'ADMIN' ? '/admin/orders' : '/dashboard'">
        <img class="admin-wordmark" src="/assets/login-wordmark-navy.png" width="1026" height="177" alt="Turabi Ecommerce" />
      </a>

      <button #menuToggle class="mobile-menu-toggle" type="button" [attr.aria-expanded]="menuOpen()"
        aria-controls="dashboard-navigation" (click)="menuOpen.set(!menuOpen())">
        <span class="mobile-menu-icon" aria-hidden="true"><i></i><i></i></span>
        {{ menuOpen() ? 'Close menu' : 'Menu' }}
      </button>
      <nav id="dashboard-navigation" class="navigation" aria-label="Dashboard navigation"
        [class.mobile-open]="menuOpen()" (keydown.escape)="menuOpen.set(false); menuToggle.focus()">
        <ul class="nav-list">
          <li class="nav-section-label">{{ role().trim().toUpperCase() === 'ADMIN' ? 'OPERATIONS' : 'SHOP' }}</li>
          @for (item of items; track item.label) {
            <li>
              @if (item.path; as path) {
                <a
                  class="nav-row"
                  [routerLink]="path"
                  (click)="menuOpen.set(false)"
                  routerLinkActive="active"
                  ariaCurrentWhenActive="page"
                >
                  <span class="nav-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                      @switch (item.icon) {
                        @case ('notifications') { <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"/> }
                        @case ('accounts') { <circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-14a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v1"/> }
                        @case ('orders') { <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/> }
                        @case ('products') { <path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/> }
                        @case ('categories') { <rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/> }
                        @case ('settings') { <circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a7 7 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a7 7 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a7 7 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a7 7 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z"/> }
                        @case ('shop') { <path d="M4 10h16v10H4zM3 10l2-6h14l2 6M8 20v-5h8v5"/> }
                        @case ('cart') { <path d="M3 4h2l2.2 11h11.3L21 8H6"/><circle cx="9" cy="19" r="1"/><circle cx="17" cy="19" r="1"/> }
                      }
                    </svg>
                  </span>
                  <span>{{ item.label }}</span>
                  @if (path === '/admin/orders' && unreadOrders() > 0) {
                    <span class="order-badge">
                      <span aria-hidden="true">{{ unreadOrders() > 99 ? '99+' : unreadOrders() }}</span>
                      <span class="visually-hidden">{{ unreadOrders() }} new orders</span>
                    </span>
                  }
                </a>
              } @else {
                <span class="nav-row unavailable" aria-disabled="true">
                  <span class="nav-icon" aria-hidden="true">{{ item.icon }}</span>
                  <span>{{ item.label }}</span>
                </span>
              }
            </li>
          }
        </ul>

        @if (role().trim().toUpperCase() === 'CUSTOMER') {
          <picture class="sidebar-wheel" aria-hidden="true">
            <img src="assets/sidebar-wheel.gif" width="309" height="309" alt="" />
          </picture>
        }

        <div class="account-nav">
          <p class="nav-section-label">ACCOUNT</p>
          <a class="nav-row" [routerLink]="sessionsRoute()" (click)="menuOpen.set(false)"
             routerLinkActive="active" ariaCurrentWhenActive="page">
            <span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6m-6 4h6m-6 4h3"/></svg></span>
            <span>Session Management</span>
          </a>
          <a
            class="nav-row"
            [routerLink]="profileRoute()"
            (click)="menuOpen.set(false)"
            routerLinkActive="active"
            ariaCurrentWhenActive="page"
          >
            <span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span>
            <span>My profile</span>
          </a>
        </div>
      </nav>
    </aside>
  `,
  styles: `
    :host {
      display: block;
      background: #10233d;
      color: #eef3ff;
    }

    .sidebar {
      display: flex;
      min-height: 100%;
      flex-direction: column;
      padding: 1.35rem 0.85rem 1rem;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin: 0 0.4rem 1.75rem;
      color: #fff;
      font-size: 1.05rem;
      font-weight: 800;
      line-height: 1.12;
      text-decoration: none;
    }

    .brand img {
      flex: none;
    }

    .brand .admin-wordmark {
      box-sizing: border-box;
      width: min(100%, 12rem);
      height: auto;
      padding: 0;
      background: transparent;
      filter: brightness(0) invert(1);
      object-fit: contain;
    }
    .navigation {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 1rem;
    }

    .nav-list {
      display: grid;
      gap: 0.35rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .nav-section-label {
      margin: .35rem .7rem .15rem;
      color: #a7aaa3;
      font-size: .64rem;
      font-weight: 750;
      letter-spacing: .14em;
      list-style: none;
    }

    .nav-row {
      position: relative;
      display: flex;
      align-items: center;
      gap: 0.65rem;
      min-height: 3rem;
      padding: 0.35rem 0.55rem 0.35rem 0.7rem;
      border: 1px solid transparent;
      border-radius: 0.7rem;
      color: #eef3ff;
      font-size: 0.9rem;
      font-weight: 650;
      text-decoration: none;
      transition: background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
    }

    a.nav-row::before {
      position: absolute;
      inset-block: 0.5rem;
      inset-inline-start: 0.15rem;
      width: 3px;
      border-radius: 999px;
      background: var(--nav-indicator, var(--turabi-accent));
      content: '';
      opacity: 0;
      transform: scaleY(0.25);
      transition: opacity 180ms ease, transform 180ms ease;
    }

    a.nav-row:is(:hover, :focus-visible) {
      border-color: #334c81;
      background: #16274f;
    }

    .sidebar.admin-sidebar {
      background: #10233d;
    }

    .admin-sidebar a.nav-row:is(:hover, :focus-visible):not(.active) {
      background: #1b385b;
      border-color: #355a83;
      box-shadow: none;
    }

    a.nav-row.active {
      border-color: var(--nav-selected-border, var(--turabi-accent));
      background: var(--nav-selected-bg, linear-gradient(110deg, #153075, #11275c));
      color: #fff;
    }

    a.nav-row.active::before {
      opacity: 1;
      transform: scaleY(1);
    }

    .nav-icon {
      position: relative;
      display: grid;
      width: 2.2rem;
      height: 2.2rem;
      flex: none;
      place-items: center;
      border: 1px solid #40537e;
      border-radius: 0.55rem;
      color: #dfe8ff;
      font-size: 1.15rem;
      line-height: 1;
      transition: border-color 180ms ease, color 180ms ease;
    }
    .nav-icon svg { width: 1.08rem; height: 1.08rem; }

    .active .nav-icon {
      border-color: var(--nav-selected-border, var(--turabi-accent));
      color: var(--nav-selected-icon, #fff);
    }

    .order-badge {
      margin-inline-start: auto;
      padding: 0.15rem 0.45rem;
      min-width: 1.4rem;
      border-radius: 999px;
      background: #d7e4f2;
      color: #132641;
      font-size: var(--font-size-secondary);
      font-weight: 750;
      text-align: center;
    }

    .profile-icon::before,
    .profile-icon::after {
      position: absolute;
      border: 1.5px solid currentColor;
      content: '';
    }

    .profile-icon::before {
      top: 0.4rem;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
    }

    .profile-icon::after {
      bottom: 0.4rem;
      width: 0.95rem;
      height: 0.55rem;
      border-radius: 0.5rem 0.5rem 0.2rem 0.2rem;
    }

    .unavailable {
      color: var(--text-muted-on-dark);
    }

    .unavailable .nav-icon {
      color: inherit;
    }

    .sidebar-wheel {
      display: none;
    }

    @media (min-width: 768px) and (min-height: 620px) {
      .sidebar-wheel {
        display: block;
        flex: 1 1 0;
        min-height: 0;
        width: 100%;
        margin: .15rem auto 0;
      }

      .sidebar-wheel img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: 68% center;
        mask-image: linear-gradient(transparent, #000 15%, #000 80%, transparent),
          linear-gradient(90deg, transparent, #000 13%, #000 87%, transparent);
        mask-composite: intersect;
      }
    }

    .account-nav {
      margin-top: auto;
      padding-top: 0.85rem;
      border-top: 1px solid #34466f;
    }
    .account-nav .nav-section-label { margin: 0 .7rem .35rem; }

    a:focus-visible {
      outline: 2px solid var(--nav-focus, #79d4ff);
      outline-offset: 2px;
    }

    .mobile-menu-toggle { display: none; }
    @media (max-width: 767px) {
      .sidebar { position: relative; }
      .sidebar .brand { margin: 0; padding-right: 6rem; }
      .mobile-menu-toggle {
        position: absolute;
        top: .85rem;
        right: .85rem;
        display: flex;
        gap: .5rem;
        align-items: center;
        min-height: 2.5rem;
        padding: .3rem .55rem;
        border: 1px solid #ffffff4d;
        border-radius: .55rem;
        background: #132641;
        color: #fff;
      }
      .mobile-menu-icon { display: grid; gap: 4px; width: 1rem; }
      .mobile-menu-icon i { display: block; height: 2px; background: currentColor; transition: transform .22s ease; }
      [aria-expanded='true'] .mobile-menu-icon i:first-child { transform: translateY(3px) rotate(45deg); }
      [aria-expanded='true'] .mobile-menu-icon i:last-child { transform: translateY(-3px) rotate(-45deg); }
      .sidebar .navigation:not(.mobile-open) { display: none; }
      .sidebar .navigation.mobile-open { margin-top: .65rem; animation: mobile-nav-reveal .28s ease-out; }
    }
    @keyframes mobile-nav-reveal { from { clip-path: inset(0 0 100%); } to { clip-path: inset(0); } }

    @media (max-width: 767px) {
      .sidebar {
        padding: 0.85rem;
      }

      .brand {
        margin-bottom: 0.85rem;
      }

      .nav-list {
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
      }
      .nav-section-label { grid-column: 1 / -1; }
    }

    @media (prefers-reduced-motion: reduce) {
      .nav-row,
      .nav-icon,
      a.nav-row::before {
        transition: none;
      }
    }
  `,
})
export class DashboardNavComponent {
  readonly menuOpen = signal(false);
  readonly role = input('');
  readonly unreadOrders = input(0);
  readonly sessionsRoute = computed(() => accountRouteForRole(this.role(), 'sessions'));
  readonly profileRoute = computed(() => accountRouteForRole(this.role(), 'profile'));

  private readonly adminItems: readonly NavItem[] = [
    { label: 'Notifications', icon: 'notifications', path: '/admin/notifications' },
    { label: 'Accounts', icon: 'accounts', path: '/admin/accounts' },
    { label: 'Orders', icon: 'orders', path: '/admin/orders' },
    { label: 'Products', icon: 'products', path: '/admin/products' },
    { label: 'Categories', icon: 'categories', path: '/admin/categories' },
{
  label: 'System lookups',
  icon: 'settings',
  path: '/admin/system-lookups',
  },
  ];

  private readonly customerItems: readonly NavItem[] = [
    { label: 'Shop', icon: 'shop', path: '/shop/catalog' },
    { label: 'Shopping Cart', icon: 'cart', path: '/shop/cart' },
    { label: 'Order History', icon: 'orders', path: '/shop/orders' },
    { label: 'Notifications', icon: 'notifications', path: '/shop/notifications' },
  ];

  get items(): readonly NavItem[] {
    switch (this.role().trim().toUpperCase()) {
      case 'ADMIN':
        return this.adminItems;
      case 'CUSTOMER':
        return this.customerItems;
      default:
        return [];
    }
  }
}





