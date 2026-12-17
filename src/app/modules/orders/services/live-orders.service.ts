import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SystemHubService } from '../../../common/services/system-hub.service';


type OrderChange =
  | { kind: 'created'; id: number; statusId: number }
  | { kind: 'updated'; order?: { id: number; isRead: boolean; status: string; statusId: number } }
  | { kind: 'reconnected' };

@Injectable()
export class LiveOrdersService {
  private readonly hubs = inject(SystemHubService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changes = new Subject<OrderChange>();
  private readonly unread = signal(0);
  private readonly unreadIds = new Set<number>();
  private readonly recentOrderIds = new Set<number>();
  private started = false;
  private readonly sessionEnded = new Subject<void>();

  readonly orderChanges = this.changes.asObservable();
  readonly unreadCount = this.unread.asReadonly();

  acknowledgeOrder(id: number): void {
    if (this.unreadIds.delete(id)) {
      this.unread.set(this.unreadIds.size);
    }
  }

  reset(): void {
    this.sessionEnded.next();
    this.started = false;
    this.unreadIds.clear();
    this.recentOrderIds.clear();
    this.unread.set(0);
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;

    this.hubs.orderCreated.pipe(takeUntil(this.sessionEnded), takeUntilDestroyed(this.destroyRef)).subscribe(order => {
      if (!Number.isInteger(order?.id) || !Number.isInteger(order.statusId)) return;

      if (!this.recentOrderIds.has(order.id)) {
        if (this.recentOrderIds.size >= 512) {
          const oldest = this.recentOrderIds.values().next();
          if (!oldest.done) this.recentOrderIds.delete(oldest.value);
        }
        this.recentOrderIds.add(order.id);
        if (order.isRead !== true) {
          this.unreadIds.add(order.id);
          this.unread.set(this.unreadIds.size);
        }
      }
      this.changes.next({ kind: 'created', id: order.id, statusId: order.statusId });
    });
    this.hubs.orderUpdated.pipe(takeUntil(this.sessionEnded), takeUntilDestroyed(this.destroyRef)).subscribe(order => {
      if (order?.isRead === true) this.acknowledgeOrder(order.id);
      this.changes.next({ kind: 'updated', order });
    });
    this.hubs.reconnected.pipe(takeUntil(this.sessionEnded), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.changes.next({ kind: 'reconnected' });
    });
  }
}
