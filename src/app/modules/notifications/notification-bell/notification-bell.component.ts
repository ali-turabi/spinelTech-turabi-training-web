import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ClickOutsideDirective } from '../../../common/directives/click-outside.directive';
import { RouterLink } from '@angular/router';
import { notificationIcon, notificationLink, relativeNotificationTime } from '../notification-display';
import { NotificationStateService, type Notification } from '../services/notification-state.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-notification-bell',
  standalone: true,
  imports: [RouterLink, ClickOutsideDirective],
  templateUrl: './notification-bell.component.html',
  styleUrl: './notification-bell.component.css',
})
export class NotificationBellComponent {
  readonly state = inject(NotificationStateService);
  readonly icon = notificationIcon;
  readonly link = (item: Notification) => notificationLink(item, this.state.customer());
  readonly relativeTime = relativeNotificationTime;
}
