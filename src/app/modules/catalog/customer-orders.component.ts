import { adaptivePageSize } from '../../common/utils/adaptive-page-size';
import { ToastService } from '../../common/components/toast/toast.service';
import { AnimatedBorderDirective } from '../../common/motion/animated-border.directive';
import { MotionChangeDirective } from '../../common/motion/motion-change.directive';
import { MotionDirective } from '../../common/motion/motion.directive';
import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, inject, signal, type OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of, switchMap, type Subscription } from 'rxjs';
import { OrderDetailsDialogComponent, type OrderDetails } from '../orders/order-details-dialog.component';
import { getApiMessage } from '../../common/utils/api-message';
import { ShopService } from './services/shop.service';

interface Order { id: number; orderDate: string; totalAmount: number; status: string; }
type Details = OrderDetails & { id: number; statusId: number };

@Component({
  standalone: true,
  imports: [AnimatedBorderDirective, MotionDirective, MotionChangeDirective, DatePipe, DecimalPipe, NgTemplateOutlet, RouterLink, OrderDetailsDialogComponent, FormsModule],
  templateUrl: './customer-orders.component.html',
  styleUrl: './customer-orders.component.css',
})
export class CustomerOrdersComponent implements OnInit {
  private readonly toast = inject(ToastService);
  private readonly shop = inject(ShopService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly detailId = signal<number | null>(null);

  closeDetails(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { detail: null },
      queryParamsHandling: 'merge',
      state: { confirmedCheckout: this.placed() },
    });
  }

  private readonly lifetime = inject(DestroyRef);
  private listRequest?: Subscription;
  readonly orders = signal<Order[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly pages = signal(0);
  readonly loading = signal(true);
  readonly detailLoading = signal(false);
  readonly details = signal<Details | null>(null);
  readonly detailError = signal('');
  readonly listError = signal('');
  readonly placed = signal(false);
  readonly cancelling = signal(false);
  readonly confirmingCancel = signal(false);

  orderId: number | null = null;
  status: number | null = null;
  readonly statuses = signal<{id: number; label: string}[]>([]);

  clearFilters(): void {
    this.orderId = null;
    this.status = null;

  }

  pageSize = 0;

  constructor() {
    adaptivePageSize({ row: 54, mobileRow: 175 }, size => { this.pageSize = size; this.load(1); });
  }
  ngOnInit(): void {
    this.shop.orderStatuses().pipe(takeUntilDestroyed(this.lifetime)).subscribe({
      next: values => this.statuses.set(values),
      error: () => this.statuses.set([]),
    });

    this.route.queryParamMap.pipe(
      switchMap(params => {
        this.placed.set(window.history.state?.confirmedCheckout === true);
        this.detailError.set('');
        this.confirmingCancel.set(false);
        const id = Number(params.get('detail'));
        this.detailId.set(Number.isSafeInteger(id) && id > 0 ? id : null);
        if (this.detailId() !== null) this.details.set(null);
        this.detailLoading.set(this.detailId() !== null);
        return this.detailLoading() ? this.shop.order(id).pipe(catchError(error => {
          this.detailError.set(getApiMessage(error, 'This order is unavailable.'));
          return of(null);
        })) : of(null);
      }), takeUntilDestroyed(this.lifetime),
    ).subscribe(value => { if (this.detailId() !== null) this.details.set(value); this.detailLoading.set(false); });
  }

  load(page: number): void {
    if (!this.pageSize) return;
    if (page < 1) return;
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.listError.set('');
    this.listRequest = this.shop.orders(page, this.orderId && Number.isInteger(this.orderId) && this.orderId <= 2147483647 && this.orderId > 0 ? this.orderId : null, this.status, this.pageSize).pipe(takeUntilDestroyed(this.lifetime), finalize(() => this.loading.set(false)))
      .subscribe({
        next: result => { this.orders.set(result.items); this.totalCount.set(result.totalCount); this.page.set(result.pageNumber); this.pages.set(result.totalPages); },
        error: error => this.listError.set(getApiMessage(error, 'Could not load your orders.')),
      });
  }

  cancel(order: Details): void {
    if (this.cancelling()) return;
    this.cancelling.set(true);
    this.shop.cancel(order.id).pipe(takeUntilDestroyed(this.lifetime), finalize(() => this.cancelling.set(false)))
      .subscribe({
        next: result => {
          if (result.success) {
            this.toast.success('Order cancelled', getApiMessage(result, 'Your order was cancelled.'));
            this.confirmingCancel.set(false);
            if (this.details()?.id === order.id) this.details.set({ ...order, statusId: 4, status: this.statuses().find(option => option.id === 4)?.label ?? 'Cancelled' });
            this.load(this.page());
          } else this.toast.error('Cancellation failed', getApiMessage(result, 'Could not cancel this order.'));
        },
        error: error => this.toast.error('Cancellation failed', getApiMessage(error, 'Could not cancel this order.')),
      });
  }
}
