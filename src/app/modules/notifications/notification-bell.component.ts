import { MotionChangeDirective } from '../../common/motion/motion-change.directive';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { notificationIcon, notificationLink, relativeNotificationTime } from './notification-display';
import { ReadWhenVisibleDirective } from './read-when-visible.directive';
import { NotificationStateService, type Notification } from './services/notification-state.service';

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [MotionChangeDirective, RouterLink, ReadWhenVisibleDirective],
  templateUrl: './notification-bell.component.html',
  styleUrl: './notification-bell.component.css',
})
export class NotificationBellComponent {
  readonly state = inject(NotificationStateService);
  readonly icon = notificationIcon;
  readonly link = (item: Notification) => notificationLink(item, this.state.customer());
  readonly relativeTime = relativeNotificationTime;
}
