import { adaptivePageSize } from '../../common/utils/adaptive-page-size';
import { MotionChangeDirective } from '../../common/motion/motion-change.directive';
import { ToastService } from '../../common/components/toast/toast.service';
import { AnimatedBorderDirective } from '../../common/motion/animated-border.directive';
import { MotionDirective } from '../../common/motion/motion.directive';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { OrdersService } from '../orders/services/orders.service';
import { HttpParams } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, map, of, Subject, switchMap, timer } from 'rxjs';
import { HttpClientService } from '../../common/services/http-client.service';
import { getApiMessage } from '../../common/utils/api-message';

interface Account {
  id: number;
  fullName: string;
  email: string;
  isActive: boolean;
  orderCount: number;
  deliveredCount: number;
  deliveredTotal: number;
}

interface AccountPage {
  items: Account[];
  totalCount: number;
  pageNumber: number;
  totalPages: number;
}

@Component({
  selector: 'app-admin-accounts',
  standalone: true,
  imports: [ AnimatedBorderDirective, MotionDirective, MotionChangeDirective, DatePipe, DecimalPipe, RouterLink],
  templateUrl: './admin-accounts.component.html',
  styleUrl: './admin-accounts.component.css',
})
export class AdminAccountsComponent {
  initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase();
  }
  private readonly toast = inject(ToastService);
  private readonly api = inject(HttpClientService);
  private readonly requests = new Subject<{ page: number; delay: number }>();
  readonly term = signal('');
  readonly status = signal('');
  readonly statusTarget = signal<Account | null>(null);
  readonly savingStatus = signal(false);
  readonly statusError = signal('');
  private readonly lifetime = inject(DestroyRef);
  readonly results = signal<AccountPage | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  private readonly orders = inject(OrdersService);
  private readonly historyRequests = new Subject<{ id: number; page: number } | null>();
  readonly customer = signal<Account | null>(null);
  readonly history = signal<{
    items: { id: number; userId: number; orderDate: string; status: string; totalAmount: number }[];
    totalCount: number; pageNumber: number; totalPages: number; deliveredOrderTotal: number;
  } | null>(null);
  readonly historyError = signal('');
  readonly historyLoading = signal(false);

  accountPageSize = 0;

  constructor() {
    adaptivePageSize({ row: 54, mobileRow: 230 }, size => { this.accountPageSize = size; this.load(1); });
    this.historyRequests.pipe(
      switchMap(request => request ? this.orders.getAdminOrders(request.page, 10, null, null, request.id).pipe(
        map(result => {
          if (typeof result.deliveredOrderTotal !== 'number' ||
              !result.items.every((order: { userId: number }) => order.userId === request.id)) {
            throw new Error('The server did not return customer-scoped history.');
          }
          return { result, error: '' };
        }),
        catchError(error => of({ result: null, error: getApiMessage(error, 'Unable to load customer history.') })),
      ) : of({ result: null, error: '' })),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(({ result, error }) => {
      this.history.set(result);
      this.historyError.set(error);
      this.historyLoading.set(false);
    });
    this.requests.pipe(
      switchMap(({ page, delay }) => {
        let params = new HttpParams().set('searchTerm', this.term().trim()).set('pageNumber', page).set('pageSize', this.accountPageSize);
        if (this.status()) params = params.set('isActive', this.status());
        return timer(delay).pipe(
          switchMap(() => this.api.get('account/admin/accounts', params)),
          map((result: AccountPage) => ({ result, error: '' })),
          catchError(error => of({ result: null, error: getApiMessage(error, 'Unable to load accounts.') })),
        );
      }),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(({ result, error }) => {
      this.results.set(result);
      this.error.set(error);
      this.loading.set(false);
    });

  }

  openHistory(account: Account, dialog: HTMLDialogElement): void {
    this.customer.set(account);
    this.history.set(null);
    this.loadHistory(1);
    dialog.showModal();
  }

  closeHistory(): void {
    this.customer.set(null);
    this.historyRequests.next(null);
  }

  loadHistory(page: number): void {
    const customer = this.customer();
    if (!customer) return;
    this.historyLoading.set(true);
    this.historyError.set('');
    this.historyRequests.next({ id: customer.id, page });
  }

  filterStatus(status: string): void {
    this.status.set(status);

  }

  openStatus(account: Account, dialog: HTMLDialogElement): void {
    this.statusError.set('');
    this.statusTarget.set(account);
    dialog.showModal();
  }

  preventStatusCancel(event: Event): void {
    if (this.savingStatus()) event.preventDefault();
  }

  saveStatus(dialog: HTMLDialogElement): void {
    const account = this.statusTarget();
    if (!account || this.savingStatus()) return;
    this.savingStatus.set(true);
    this.statusError.set('');
    this.api.post('account/admin/accounts/status', { customerId: account.id, isActive: !account.isActive }).pipe(
      takeUntilDestroyed(this.lifetime),
      finalize(() => this.savingStatus.set(false)),
    ).subscribe({
      next: () => {
        this.toast.success('Customer status updated', account.isActive ? 'Customer deactivated.' : 'Customer reactivated.');
        dialog.close();
        this.load(1);
      },
      error: error => this.toast.error('Customer status update failed', getApiMessage(error, 'Unable to update the customer status.')),
    });
  }

  search(term: string): void {
    this.term.set(term);
    this.load(1, term ? 250 : 0);
  }

  load(page: number, delay = 0): void {
    if (!this.accountPageSize) return;
    this.error.set('');
    this.loading.set(true);
    this.requests.next({ page, delay });
  }
}
