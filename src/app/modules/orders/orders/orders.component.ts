import { adaptivePageSize } from '../../../common/utils/adaptive-page-size';
import { ChangeDetectionStrategy, signal } from '@angular/core';
import { ToastService } from '../../../common/components/toast/toast.service';
import { DatePipe, DecimalPipe, DOCUMENT } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, type ElementRef, inject, type OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { catchError, distinctUntilChanged, finalize, fromEvent, map, of, switchMap, timeout, TimeoutError, type Subscription } from 'rxjs';

import { getApiMessage } from '../../../common/utils/api-message';
import { LiveOrdersService } from '../services/live-orders.service';
import { OrderDetailsDialogComponent, type OrderDetails } from '../order-details-dialog/order-details-dialog.component';
import { OrdersService } from '../services/orders.service';

interface AdminOrder {
  id: number;
  userId: number;
  customerName?: string | null;
  orderDate: string;
  totalAmount: number;
  status: string;
  isRead: boolean;
}

interface OrderStatusOption {
  code: string;
  label: string;
  value: number;
}

const NEXT_STATUS_CODE = new Map<string, string>([
  ['PENDING', 'CONFIRMED'],
  ['CONFIRMED', 'SHIPPED'],
  ['SHIPPED', 'DELIVERED'],
]);

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-orders',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, OrderDetailsDialogComponent],
  templateUrl: './orders.component.html',
  styleUrl: './orders.component.css',
})
export class OrdersComponent implements OnInit {
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly liveOrders = inject(LiveOrdersService);
  private readonly ordersService = inject(OrdersService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly changeDetector = inject(ChangeDetectorRef);
  private listRequest?: Subscription;
  private pendingLivePage?: number;

  @ViewChild('statusDialog', { static: true })
  private statusDialog!: ElementRef<HTMLDialogElement>;

  readonly orders = signal<AdminOrder[]>([]);
  statuses: OrderStatusOption[] = [];
  statusFilter: number | null = null;
  orderIdFilter: number | null = null;

  pageNumber = 1;
  pageSize = 0;
  totalCount = 0;
  totalPages = 0;
  hasNextPage = false;

  readonly isLoading = signal(true);
  isLoadingStatuses = false;
  editingOrder: AdminOrder | null = null;
  selectedStatus = '';
  isSaving = false;

  readonly listError = signal('');
  statusesError = '';
  updateError = '';

  readError = '';
  detailId: number | null = null;
  detailLoading = false;
  detailError = '';
  detail: OrderDetails | null = null;
  readonly liveHighlightIds = signal<ReadonlySet<number>>(new Set());
  private readonly liveHighlightTimers = new Map<number, ReturnType<typeof setTimeout>>();
  readonly highlightedOrderIds = new Set<number>();
  private readonly readingIds = new Set<number>();

  get firstOrderNumber(): number {
    return (this.pageNumber - 1) * this.pageSize + 1;
  }

  get visiblePages(): number[] {
    const count = Math.min(4, this.totalPages);
    const start = Math.max(1, Math.min(this.pageNumber - 1, this.totalPages - count + 1));
    return Array.from({ length: count }, (_, index) => start + index);
  }

  get hasFilters(): boolean {
    return this.statusFilter !== null || this.orderIdFilter !== null;
  }

  constructor() {
    adaptivePageSize({ row: 54, mobileRow: 78 }, size => {
      this.pageSize = size;
      this.loadOrders(1);
    });
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(
      map(params => Number(params.get('detail'))),
      distinctUntilChanged(),
      switchMap(id => {
        this.detailId = Number.isSafeInteger(id) && id > 0 ? id : null;
        this.detail = null;
        this.detailError = '';
        this.detailLoading = this.detailId !== null;
        this.changeDetector.markForCheck();
        return this.detailId === null ? of(null) :
          this.ordersService.getDetails(this.detailId).pipe(catchError(() => {
            this.detailError = 'This order is unavailable.';
            return of(null);
          }));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(order => {
      this.detail = order;
      this.detailLoading = false;
      this.changeDetector.markForCheck();
    });
    fromEvent(this.document, 'visibilitychange')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.acknowledgeVisibleOrders());
    this.liveOrders.orderChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(change => {
        if (change.kind === 'created') {
          this.highlightLiveOrder(change.id);
          if (this.orderIdFilter === null && (this.statusFilter === null || change.statusId === this.statusFilter)) {
            this.loadOrders(1, true);
          }
        } else if (
          change.kind !== 'updated' || !change.order?.isRead ||
          !this.readingIds.has(change.order.id) ||
          !this.orders().some(row => row.id === change.order?.id && row.status === change.order.status)
        ) {
          if (change.kind === 'updated' && change.order) this.highlightLiveOrder(change.order.id);
          this.loadOrders(this.pageNumber, true);
        }
      });

    this.destroyRef.onDestroy(() => this.liveHighlightTimers.forEach(timer => clearTimeout(timer)));
    this.loadStatuses();
  }

  closeDetails(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { detail: null },
      queryParamsHandling: 'merge',
    });
  }

  loadStatuses(): void {
    if (this.isLoadingStatuses) {
      return;
    }

    this.isLoadingStatuses = true;
    this.statusesError = '';

    this.ordersService.getOrderStatuses()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isLoadingStatuses = false;
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          const items: unknown = response?.items;

          if (!Array.isArray(items)) {
            this.statusesError = 'The order statuses could not be read.';
            return;
          }

          this.statuses = items
            .filter(item =>
              typeof item?.code === 'string' &&
              item.code.trim() !== '' &&
              typeof item.name === 'string' &&
              item.name.trim() !== '' &&
              Number.isInteger(item.numericValue),
            )
            .map(item => ({
              code: item.code.trim().toUpperCase(),
              label: item.name.trim(),
              value: item.numericValue,
            }));

          if (this.statuses.length === 0) {
            this.statusesError = 'No active order statuses found.';
          }
        },
        error: (error: unknown) => {
          this.statusesError = getApiMessage(error, 'Unable to load order statuses.');
        },
      });
  }

  filterByOrderId(value: number | null): void {
    this.orderIdFilter = value !== null && Number.isInteger(value) && value > 0 && value <= 2147483647 ? value : null;
    this.loadOrders(1);
  }

  clearFilters(): void {
    this.statusFilter = null;
    this.filterByOrderId(null);
  }

  changeStatusFilter(value: number | null): void {
    this.statusFilter = value;
    this.loadOrders(1);
  }

  changePage(page: number): void {
    if (!this.isLoading() && page !== this.pageNumber && page >= 1 && page <= this.totalPages) {
      this.loadOrders(page);
    }
  }

  loadOrders(page = this.pageNumber, background = false): void {
    if (!this.pageSize) return;
    if (background && this.listRequest && !this.listRequest.closed) {
      this.pendingLivePage = Math.min(page, this.pendingLivePage ?? page);
      return;
    }

    this.pendingLivePage = undefined;
    this.listRequest?.unsubscribe();
    this.pageNumber = page;
    this.isLoading.set(!background || this.isLoading());
    this.listError.set('');
    this.changeDetector.markForCheck();

    this.listRequest = this.ordersService.getAdminOrders(page, this.pageSize, this.statusFilter, this.orderIdFilter)
      .pipe(timeout(12000), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (!Array.isArray(response?.items)) {
            this.reportListError('The order list could not be read.', background);
            return;
          }

          const lastPage = Math.max(1, response.totalPages);
          if (page > lastPage) {
            this.loadOrders(lastPage);
            return;
          }

          this.orders.set(response.items);
          this.pageNumber = response.pageNumber;
          this.pageSize = response.pageSize;
          this.totalCount = response.totalCount;
          this.totalPages = response.totalPages;
          this.hasNextPage = response.hasNextPage;
          this.isLoading.set(false);
          this.acknowledgeVisibleOrders();
        },
        error: (error: unknown) => {
          this.reportListError(error instanceof TimeoutError ? 'The order request timed out. Please try again.' : getApiMessage(error, 'Unable to load orders.'), background);
          this.flushLiveRefresh();
        },
        complete: () => this.flushLiveRefresh(),
      });
  }

  private reportListError(message: string, background: boolean): void {
    this.isLoading.set(false);
    if (!background || this.orders().length === 0) this.listError.set(message);
    this.toast.fromTemplate('error', 'UI_ORDERS_FAILED');
  }

  private flushLiveRefresh(): void {
    if (this.pendingLivePage === undefined) {
      return;
    }

    // Wait until the completed HTTP subscription is closed.
    queueMicrotask(() => {
      if (this.pendingLivePage !== undefined) {
        this.loadOrders(this.pendingLivePage, true);
      }
    });
  }

  private acknowledgeVisibleOrders(): void {
    if (this.document.visibilityState !== 'visible' || this.isLoading() || this.listError()) {
      return;
    }

    for (const order of this.orders()) {
      if (order.isRead === false) {
        this.highlightedOrderIds.add(order.id);
        this.changeDetector.markForCheck();
        this.markRead(order);
      }
    }
  }

  private markRead(order: AdminOrder): void {
    if (order.isRead || this.readingIds.has(order.id)) {
      return;
    }

    this.readError = '';
    this.readingIds.add(order.id);
    this.ordersService.markRead(order.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.readingIds.delete(order.id)),
      )
      .subscribe({
        next: () => {
          this.liveOrders.acknowledgeOrder(order.id);
          this.orders.update(rows => rows.map(row => row.id === order.id ? { ...row, isRead: true } : row));
        },
        error: (error: unknown) => {
          this.readError = getApiMessage(error, 'Unable to mark the order as read.');
          this.changeDetector.markForCheck();
        },
      });
  }

  statusCodeFor(status: string): string | undefined {
    const label = status.trim().toLowerCase();
    return this.statuses.find(item => item.label.toLowerCase() === label)?.code;
  }

  nextStatusFor(status: string): OrderStatusOption | undefined {
    const code = this.statusCodeFor(status);
    const nextCode = code && NEXT_STATUS_CODE.get(code);
    return this.statuses.find(item => item.code === nextCode);
  }

  customerInitials(name: string | null | undefined): string {
    return name?.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase() || 'C';
  }

  private highlightLiveOrder(id: number): void {
    clearTimeout(this.liveHighlightTimers.get(id));
    this.liveHighlightIds.update(ids => new Set([...ids, id]));
    this.liveHighlightTimers.set(id, setTimeout(() => {
      this.liveHighlightTimers.delete(id);
      this.liveHighlightIds.update(ids => new Set([...ids].filter(orderId => orderId !== id)));
    }, 2400));
  }

  openEditor(order: AdminOrder): void {
    if (this.editingOrder || !this.nextStatusFor(order.status)) {
      return;
    }

    this.editingOrder = order;
    this.selectedStatus = '';
    this.updateError = '';

    this.changeDetector.detectChanges();
    this.statusDialog.nativeElement.showModal();
  }

  cancelEditor(event: Event): void {
    event.preventDefault();
    this.closeEditor();
  }

  closeEditor(): void {
    if (!this.isSaving) {
      this.statusDialog.nativeElement.close();

    }
  }

  saveSelectedStatus(event: Event): void {
    event.preventDefault();
    const order = this.editingOrder;
    if (this.isSaving || !order) {
      return;
    }

    const nextStatus = this.nextStatusFor(order.status);
    if (!nextStatus || this.selectedStatus !== String(nextStatus.value)) {
      return;
    }

    this.isSaving = true;
    this.updateError = '';

    this.ordersService.updateStatus(order.id, nextStatus.value)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isSaving = false;
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          if (response?.success !== true) {
            this.toast.fromTemplate('error', 'UI_STATUS_FAILED');
            return;
          }

          this.isSaving = false;
          this.closeEditor();
          const toast = response.toast;
          if (toast?.code === 'UI_STATUS_UPDATED' && toast.title?.trim() && toast.message?.trim()) {
            this.toast.success(toast.message, toast.title);
          } else {
            // Older API versions do not include the resolved toast.
            this.toast.fromTemplate('success', 'UI_STATUS_UPDATED', { OrderStatus: nextStatus.label });
          }
          this.loadOrders();
        },
        error: () => {
          this.toast.fromTemplate('error', 'UI_STATUS_FAILED');
        },
      });
  }
}

