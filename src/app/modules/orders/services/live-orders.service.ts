import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { AdminHubService } from '../../../common/services/admin-hub.service';
import { AuthSessionService } from '../../../common/services/auth-session.service';
import { ToastService } from '../../../common/components/toast/toast.service';


type OrderChange =
  | { kind: 'created'; id: number; statusId: number }
  | { kind: 'updated'; order?: { id: number; isRead: boolean; status: string } }
  | { kind: 'reconnected' };

@Injectable()
export class LiveOrdersService {
  private readonly hubs = inject(AdminHubService);
  private readonly session = inject(AuthSessionService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changes = new Subject<OrderChange>();
  private readonly unread = signal(0);
  private readonly unreadIds = new Set<number>();
  private readonly recentOrderIds = new Set<number>();
  private started = false;

  readonly orderChanges = this.changes.asObservable();
  readonly unreadCount = this.unread.asReadonly();

  acknowledgeOrder(id: number): void {
    if (this.unreadIds.delete(id)) {
      this.unread.set(this.unreadIds.size);
    }
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;

    this.hubs.connect('/hubs/orders', (connection, isCurrent) => {
      connection.on('SessionRevoked', () => {
        if (!isCurrent()) return;
        this.session.endSession();
        this.toast.warning('Session ended', 'This session was signed out.');
      });
      connection.on('OrderCreated', (order: { id: number; statusId: number; isRead?: boolean }) => {
        if (isCurrent() && Number.isInteger(order?.id) && Number.isInteger(order.statusId)) {
          if (!this.recentOrderIds.has(order.id)) {
            if (this.recentOrderIds.size >= 512) {
              const oldest = this.recentOrderIds.values().next();
              if (!oldest.done) {
                this.recentOrderIds.delete(oldest.value);
              }
            }
            this.recentOrderIds.add(order.id);
            if (order.isRead !== true) {
              this.unreadIds.add(order.id);
              this.unread.set(this.unreadIds.size);
            }
          }
          this.changes.next({ kind: 'created', id: order.id, statusId: order.statusId });
        }
      });
      connection.on('OrderUpdated', (order?: { id: number; isRead: boolean; status: string }) => {
        if (isCurrent()) {
          if (order?.isRead === true) {
            this.acknowledgeOrder(order.id);
          }
          this.changes.next({ kind: 'updated', order });
        }
      });
    }, reconnected => {
      if (reconnected) this.changes.next({ kind: 'reconnected' });
    });
    this.destroyRef.onDestroy(() => this.changes.complete());
  }
}
