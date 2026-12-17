import { ProfileStore } from '../../../common/services/profile-store.service';
import { LiveOrdersService } from '../../orders/services/live-orders.service';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { ClickOutsideDirective } from '../../../common/directives/click-outside.directive';
import { profileRouteForRole } from '../../../common/utils/account-route';

interface NavItem {
  label: string;
  icon: string;
  path: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, ClickOutsideDirective],
  templateUrl: './dashboard-nav.component.html',
  styleUrl: './dashboard-nav.component.css',
})
export class SidebarComponent {
  readonly menuOpen = input(false);
  readonly dismiss = output<void>();
  readonly escapeMenu = output<void>();

  closeOutside(event: MouseEvent): void {
    if (!(event.target instanceof Element) || !event.target.closest('[data-sidebar-toggle]')) {
      this.dismiss.emit();
    }
  }
  private readonly profile = inject(ProfileStore).profile;
  readonly unreadOrders = inject(LiveOrdersService).unreadCount;

  get profileRoute(): string {
    return profileRouteForRole(this.profile()?.role ?? '');
  }

  private readonly adminItems: readonly NavItem[] = [
    { label: 'Notifications', icon: 'notifications', path: '/admin/notifications' },
    { label: 'Accounts', icon: 'accounts', path: '/admin/accounts' },
    { label: 'Orders', icon: 'orders', path: '/admin/orders' },
    { label: 'Products', icon: 'products', path: '/admin/products' },
    { label: 'Categories', icon: 'categories', path: '/admin/categories' },
    { label: 'System lookups', icon: 'settings', path: '/admin/system-lookups' },
  ];

  private readonly customerItems: readonly NavItem[] = [
    { label: 'Shop', icon: 'shop', path: '/shop/catalog' },
    { label: 'Shopping Cart', icon: 'cart', path: '/shop/cart' },
    { label: 'Order History', icon: 'orders', path: '/shop/orders' },
    { label: 'Notifications', icon: 'notifications', path: '/shop/notifications' },
  ];

  get items(): readonly NavItem[] {
    switch (this.profile()?.role) {
      case 'Admin':
        return this.adminItems;
      case 'Customer':
        return this.customerItems;
      default:
        return [];
    }
  }
}
