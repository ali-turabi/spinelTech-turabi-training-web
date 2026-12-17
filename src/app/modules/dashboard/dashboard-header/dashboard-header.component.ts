import { ChangeDetectionStrategy, Component, computed, ElementRef, EventEmitter, inject, input, output, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { profileRouteForRole } from '../../../common/utils/account-route';
import { ClickOutsideDirective } from '../../../common/directives/click-outside.directive';
import { NotificationBellComponent } from '../../notifications/notification-bell/notification-bell.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, NotificationBellComponent, ClickOutsideDirective],
  host: {
    '(document:keydown.escape)': 'dismissOpenMenu($event)',
  },
  templateUrl: './dashboard-header.component.html',
  styleUrl: './dashboard-header.component.css',
})
export class HeaderComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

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

  readonly menuOpen = input(false);
  readonly menuToggle = output<void>();

  focusMenu(): void {
    this.host.querySelector<HTMLButtonElement>('.menu-toggle')?.focus();
  }
  readonly pageTitle = input('');
  readonly fullName = input('');
  readonly role = input('');
  readonly initials = input('');
  readonly profileImageUrl = input<string | null>(null);
  readonly isSigningOut = input(false);
  readonly profileRoute = computed(() => profileRouteForRole(this.role()));

  @Output() readonly profileImageFailed = new EventEmitter<string>();
  readonly signOut = output<void>();
}




