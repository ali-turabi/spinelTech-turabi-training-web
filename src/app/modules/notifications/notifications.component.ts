import { adaptivePageSize } from '../../common/utils/adaptive-page-size';
import { AnimatedBorderDirective } from '../../common/motion/animated-border.directive';
import { MotionDirective } from '../../common/motion/motion.directive';
import { Component, DestroyRef, computed, inject, signal, type OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, auditTime, catchError, debounceTime, filter, of, switchMap, tap, timer } from 'rxjs';
import { notificationIcon, notificationLink, relativeNotificationTime } from './notification-display';
import { ReadWhenVisibleDirective } from './read-when-visible.directive';
import { NotificationStateService, type Notification, type NotificationPage } from './services/notification-state.service';

@Component({
  standalone: true,
  imports: [AnimatedBorderDirective, MotionDirective, ReactiveFormsModule, RouterLink, ReadWhenVisibleDirective],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.css',
})
export class NotificationsComponent implements OnInit {
  readonly state = inject(NotificationStateService);
  private readonly lifecycle = inject(DestroyRef);
  private readonly requested = new Subject<number>();
  readonly page = signal<NotificationPage | null>(null);
  readonly loading = signal(true);
  readonly arrivedIds = signal<ReadonlySet<number>>(new Set());
  readonly error = signal('');
  readonly filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    category: new FormControl('', { nonNullable: true }),
    type: new FormControl('', { nonNullable: true }),
    isRead: new FormControl<boolean | null>(null),
    isResolved: new FormControl<boolean | null>(null),
    oldestFirst: new FormControl(false, { nonNullable: true }),
  });
  readonly types = [
    ['OrderPlaced', 'Order placed'], ['NewOrder', 'New order'], ['OrderUpdated', 'Order updated'], ['OrderStatusChanged', 'Order status changed'],
    ['OrderCancelled', 'Order cancelled'], ['LowStock', 'Low stock'], ['OutOfStock', 'Out of stock'],
    ['StockRestored', 'Stock restored'],
  ];
  readonly entries = computed(() => (this.page()?.items ?? []).map(item => {
    const current = this.state.item(item.id);
    if (!current) return { ...item, isRead: this.state.isRead(item) };
    const newer = (current.updatedAt ?? current.createdAt) >= (item.updatedAt ?? item.createdAt);
    return { ...(newer ? current : item), isRead: this.state.isRead(item) || this.state.isRead(current) };
  }));
  readonly icon = notificationIcon;
  readonly link = (item: Notification) => notificationLink(item, this.state.customer());
  readonly relativeTime = relativeNotificationTime;

  pageSize = 0;

  constructor() {
    adaptivePageSize({ row: 86, mobileRow: 165 }, size => { this.pageSize = size; this.load(1); });
  }
  ngOnInit(): void {
    if (!this.state.customer()) {
      this.state.arrived.pipe(takeUntilDestroyed(this.lifecycle)).subscribe(id => {
        this.arrivedIds.update(ids => new Set([...ids, id]));
        timer(4500).pipe(takeUntilDestroyed(this.lifecycle)).subscribe(() => {
          this.arrivedIds.update(ids => new Set([...ids].filter(item => item !== id)));
        });
      });
    }
    this.requested.pipe(
      tap(() => { this.loading.set(true); this.error.set(''); }),
      switchMap(page => this.state.list(page, this.filters.getRawValue(), this.pageSize).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.lifecycle),
    ).subscribe(page => {
      if (page) this.page.set(page);
      else this.error.set('The notification list could not be loaded.');
      this.loading.set(false);
    });

    this.filters.valueChanges.pipe(debounceTime(300), takeUntilDestroyed(this.lifecycle))
      .subscribe(() => this.load(1));
    this.state.changed.pipe(
      filter(change => {
        const filters = this.filters.getRawValue();
        return change === 'created' || change === 'sync' ||
          (change === 'read' ? filters.isRead !== null : !!(filters.search || filters.type || filters.isResolved !== null));
      }),
      auditTime(400), takeUntilDestroyed(this.lifecycle),
    )
      .subscribe(() => this.load(this.page()?.pageNumber ?? 1));

  }

  load(page: number): void {
    if (!this.pageSize) return;
    this.requested.next(page);
  }
}
