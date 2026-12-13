import { Component, computed, ElementRef, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { accountRouteForRole } from '../../../common/utils/account-route';
import { NotificationBellComponent } from '../../notifications/notification-bell.component';

@Component({
  selector: 'app-dashboard-header',
  standalone: true,
  imports: [RouterLink, NotificationBellComponent],
  host: {
    '(document:click)': 'dismissOutsideMenus($event)',
    '(document:keydown.escape)': 'dismissOpenMenu($event)',
  },
  template: `
    <header class="topbar" [class.compact]="compact()" [class.admin-topbar]="role().trim().toUpperCase() === 'ADMIN'">
      @if (!compact()) {
        <div class="page-heading">
          <h1>{{ pageTitle() }}</h1>
        </div>
      }

      <div class="header-actions">
        @if (role() === 'Admin' || role() === 'Customer') { <app-notification-bell /> }
      <details class="account-menu" #accountMenu>
        <summary>
          <span class="avatar" aria-hidden="true">
            @if (profileImageUrl(); as url) { <img [src]="url" alt=""> }
            @else { {{ initials() || 'T' }} }
          </span>
          <span class="identity">
            <strong>{{ fullName() || 'Account' }}</strong>
            @if (role()) {
              <small>{{ role() }}</small>
            }
          </span>
        </summary>

        <div class="actions">
          <a [routerLink]="sessionsRoute()" (click)="accountMenu.open = false">Session Management</a>
          <a [routerLink]="profileRoute()" (click)="accountMenu.open = false">
            My profile
          </a>
          <button type="button" [disabled]="isSigningOut()" (click)="accountMenu.open = false; signOut.emit()">
            {{ isSigningOut() ? 'Signing out…' : 'Sign out' }}
          </button>
        </div>
      </details>
      </div>
    </header>
  `,
  styles: `
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.75rem;
      min-height: 4.5rem;
      padding: 0.75rem clamp(1rem, 3vw, 2rem);
      border-bottom: 1px solid #dfe5ef;
      background: var(--turabi-header);
      color: #f8faff;
      --notification-button-background: #172229;
      --notification-button-color: #f8faff;
      --notification-button-border: #52657f;
    }

    .topbar.admin-topbar {
      background: #fff;
      color: var(--turabi-ink);
      --notification-button-background: #f2f5f7;
      --notification-button-color: var(--turabi-action);
      --notification-button-border: var(--turabi-line);
    }

    .admin-topbar h1,
    .admin-topbar :is(.account-menu summary, app-notification-bell) { color: var(--turabi-action); }
    .admin-topbar .account-menu .identity small { color: var(--turabi-muted); }
    .admin-topbar .account-menu summary:hover,
    .admin-topbar .account-menu[open] summary { background: #f1f4f6; }

    .page-heading { min-width: 0; }
    h1 {
      margin: 0;
      font-size: clamp(1.25rem, 2.2vw, 1.7rem);
      font-weight: 750;
      letter-spacing: -.025em;
    }

    .topbar.compact { padding: 0; min-height: 0; background: transparent; border: 0; color: white; }
    .compact .header-actions { gap: clamp(.65rem, 1.6vw, 1.4rem); min-width: 0; }
    .compact .account-menu { min-width: 0; }
    .compact .account-menu summary {
      gap: .7rem;
      padding: .35rem .55rem;
      border-radius: .8rem;
      background: var(--shop-header-bg, #061426);
    }
    .compact .avatar { width: 2.75rem; height: 2.75rem; }
    .compact .identity { min-width: 0; max-width: clamp(5rem, 16vw, 12rem); line-height: 1.25; }
    .compact .identity small { color: var(--text-secondary-on-dark); }
    .compact app-notification-bell {
      flex-shrink: 0;
      --notification-button-color: #fff;
      --notification-button-background: var(--shop-header-bg, #061426);
      --notification-button-border: #52657f;
    }
    .compact summary { color: var(--text-on-dark); }
    .compact .actions { color: #132641; }

    .header-actions { display: flex; align-items: center; gap: 0.75rem; margin-inline-start: auto; }

    .account-menu { position: relative; margin-inline-start: auto; }

    summary {
      display: flex;
      align-items: center;
      gap: 0.7rem;
      padding: 0.35rem 0.65rem;
      border-radius: 0.7rem;
      cursor: pointer;
      list-style: none;
    }

    summary::-webkit-details-marker { display: none; }
    summary:hover, details[open] summary { background: #214366; }

    summary::after {
      width: 0.45rem;
      height: 0.45rem;
      border-right: 2px solid;
      border-bottom: 2px solid;
      content: '';
      transform: rotate(45deg);
    }

    details[open] summary::after { transform: rotate(225deg); }

    .avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }

    .avatar {
      position: relative;
      overflow: hidden;
      display: grid;
      flex: none;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 50%;
      background: #102969;
      color: #fff;
      font-weight: 800;
    }

    .identity { display: grid; overflow-wrap: anywhere; }
    small { color: var(--text-secondary-on-dark); }

    .actions {
      color: var(--turabi-ink);
      position: absolute;
      z-index: 2;
      inset-inline-end: 0;
      top: calc(100% + 0.4rem);
      width: 11rem;
      padding: 0.35rem;
      border: 1px solid #dfe5ef;
      border-radius: 0.75rem;
      background: var(--turabi-card);
      box-shadow: 0 12px 28px rgb(8 21 53 / 15%);
    }

    .actions > * {
      display: block;
      width: 100%;
      padding: 0.6rem 0.75rem;
      border: 0;
      border-radius: 0.45rem;
      background: transparent;
      color: inherit;
      text-align: start;
      text-decoration: none;
    }

    .actions > :hover { background: #eef2fb; }
    .actions button { color: #a82038; }
    button:disabled { opacity: 0.65; }

    :is(a, button, summary):focus-visible {
      outline: 2px solid var(--turabi-accent);
      outline-offset: 2px;
    }
  `,
})
export class DashboardHeaderComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  dismissOutsideMenus(event: MouseEvent): void {
    const path = event.composedPath();
    for (const menu of this.openMenus()) {
      if (!path.includes(menu)) menu.open = false;
    }
  }

  dismissOpenMenu(event: Event): void {
    if (event.defaultPrevented || this.host.ownerDocument.querySelector('dialog:modal')) return;

    for (const menu of this.openMenus()) {
      menu.open = false;
      if (menu.contains(this.host.ownerDocument.activeElement)) menu.querySelector('summary')?.focus();
    }
  }

  private openMenus(): NodeListOf<HTMLDetailsElement> {
    return this.host.querySelectorAll<HTMLDetailsElement>('.account-menu[open], .notification-bell[open]');
  }

  readonly compact = input(false);
  readonly pageTitle = input('');
  readonly fullName = input('');
  readonly role = input('');
  readonly initials = input('');
  readonly profileImageUrl = input<string | null>(null);
  readonly isSigningOut = input(false);
  readonly sessionsRoute = computed(() => accountRouteForRole(this.role(), 'sessions'));
  readonly profileRoute = computed(() => accountRouteForRole(this.role(), 'profile'));

  readonly signOut = output<void>();
}




