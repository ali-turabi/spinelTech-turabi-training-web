import { adaptivePageSize } from '../../common/utils/adaptive-page-size';
import { ToastService } from '../../common/components/toast/toast.service';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { OrdersService } from '../orders/services/orders.service';
import { HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, type Subscription } from 'rxjs';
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
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-admin-accounts',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RouterLink],
  templateUrl: './admin-accounts.component.html',
  styleUrl: './admin-accounts.component.css',
})
export class AdminAccountsComponent {
  private readonly changeDetector = inject(ChangeDetectorRef);
  initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase();
  }
  private readonly toast = inject(ToastService);
  private readonly api = inject(HttpClientService);
  private listRequest?: Subscription;
  private searchTimer?: ReturnType<typeof setTimeout>;
  readonly term = signal('');
  readonly status = signal('');
  readonly statusTarget = signal<Account | null>(null);
  readonly savingStatus = signal(false);
  private readonly lifetime = inject(DestroyRef);
  readonly results = signal<AccountPage | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  private readonly orders = inject(OrdersService);
  private historyRequest?: Subscription;
  readonly customer = signal<Account | null>(null);
  readonly history = signal<{
    items: { id: number; userId: number; orderDate: string; status: string; totalAmount: number }[];
    totalCount: number; pageNumber: number; totalPages: number; deliveredOrderTotal: number;
  } | null>(null);
  readonly historyError = signal('');
  readonly historyLoading = signal(false);

  accountPageSize = 0;
  private historyPageSize = 5;

  constructor() {
    adaptivePageSize({ row: 54, mobileRow: 230 }, size => { this.accountPageSize = size; this.changeDetector.markForCheck(); this.load(1); });
    adaptivePageSize({ row: 54, panel: '.accounts-report' }, size => {
      if (this.historyPageSize === size) return;
      this.historyPageSize = size;
      if (this.customer()) this.loadHistory(1);
    });
    this.lifetime.onDestroy(() => clearTimeout(this.searchTimer));
  }

  openHistory(account: Account, dialog: HTMLDialogElement): void {
    this.customer.set(account);
    this.history.set(null);
    this.loadHistory(1);
    dialog.showModal();
  }

  closeHistory(): void {
    this.customer.set(null);
    this.historyRequest?.unsubscribe();
    this.history.set(null);
  }

  loadHistory(page: number): void {
    const customer = this.customer();
    if (!customer) return;
    this.historyRequest?.unsubscribe();
    this.historyLoading.set(true);
    this.historyError.set('');
    this.historyRequest = this.orders.getAdminOrders(page, this.historyPageSize, null, null, customer.id).pipe(
      takeUntilDestroyed(this.lifetime),
      finalize(() => this.historyLoading.set(false)),
    ).subscribe({
      next: result => {
        if (!Array.isArray(result.items) || typeof result.deliveredOrderTotal !== 'number' ||
            !result.items.every((order: { userId: number }) => order.userId === customer.id)) {
          this.history.set(null);
          this.historyError.set('Unable to load customer history.');
          return;
        }
        this.history.set(result);
      },
      error: error => {
        this.history.set(null);
        this.historyError.set(getApiMessage(error, 'Unable to load customer history.'));
      },
    });
  }

  filterStatus(status: string): void {
    this.status.set(status);
    this.load(1);
  }

  openStatus(account: Account, dialog: HTMLDialogElement): void {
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
    this.api.post('account/admin/accounts/status', { customerId: account.id, isActive: !account.isActive }).pipe(
      takeUntilDestroyed(this.lifetime),
      finalize(() => this.savingStatus.set(false)),
    ).subscribe({
      next: () => {
        this.toast.fromTemplate('success', account.isActive ? 'UI_CUSTOMER_DEACTIVATED' : 'UI_CUSTOMER_REACTIVATED');
        dialog.close();
        this.load(1);
      },
      error: () => this.toast.fromTemplate('error', 'UI_CUSTOMER_STATUS_FAILED'),
    });
  }

  search(term: string): void {
    this.term.set(term);
    this.load(1, term ? 250 : 0);
  }

  load(page: number, delay = 0): void {
    if (!this.accountPageSize) return;
    clearTimeout(this.searchTimer);
    this.listRequest?.unsubscribe();
    this.error.set('');
    this.loading.set(true);
    if (delay) this.searchTimer = setTimeout(() => this.fetchAccounts(page), delay);
    else this.fetchAccounts(page);
  }

  private fetchAccounts(page: number): void {
    let params = new HttpParams()
      .set('searchTerm', this.term().trim())
      .set('pageNumber', page)
      .set('pageSize', this.accountPageSize);
    if (this.status()) params = params.set('isActive', this.status());

    this.listRequest = this.api.get<AccountPage>('account/admin/accounts', params).pipe(
      takeUntilDestroyed(this.lifetime),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: result => this.results.set(result),
      error: error => {
        this.results.set(null);
        this.error.set(getApiMessage(error, 'Unable to load accounts.'));
      },
    });
  }
}
