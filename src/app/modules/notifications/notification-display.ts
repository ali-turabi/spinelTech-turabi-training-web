import type { Notification } from './services/notification-state.service';

export function notificationLink(item: Notification, customer = false): string | null {
  if (!item.relatedEntityId) return null;
  if (item.relatedEntityType === 'Order') return customer ? '/shop/orders' : '/admin/orders';
  if (item.relatedEntityType === 'Product' && !customer) return '/admin/products';
  return null;
}

export function notificationIcon(category: string): string {
  return category === 'Orders' ? '▤' : category === 'Inventory' ? '◇' : 'ⓘ';
}

export function relativeNotificationTime(value: string): string {
  const date = new Date(value.endsWith('Z') || /[+-]\d\d:\d\d$/.test(value) ? value : value + 'Z');
  const minutes = Math.floor(Math.max(0, Date.now() - date.getTime()) / 60000);
  if (!Number.isFinite(minutes)) return '';
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}
