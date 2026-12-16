import { adaptivePageSize } from '../../common/utils/adaptive-page-size';
import { ToastService } from '../../common/components/toast/toast.service';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize, timer, type Subscription } from 'rxjs';

import { getApiMessage } from '../../common/utils/api-message';
import {
  SystemLookupsService,
  type LookupFilters,
} from './services/system-lookups.service';
interface EditableLookup {
  id: number;
  type: string;
  code: string;
  name: string;
  numericValue: number | null;
  subject: string;
  body: string;
  isActive: boolean;
  sortOrder: number | null;
}
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-system-lookups',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './system-lookups.component.html',
  styleUrl: './system-lookups.component.css',
})
export class SystemLookupsComponent {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);
  private readonly service = inject(SystemLookupsService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly defaults: LookupFilters = {
    search: '',
    isActive: null,
    pageSize: 0,
  };

  filters = { ...this.defaults };
  private filterRequest?: Subscription;
  private listRequest?: Subscription;
  private appliedFilters = { ...this.defaults };

  readonly typeLabels: Partial<Record<string, string>> = {
    EMAIL_TEMPLATE: 'Email Template',
    NOTIFICATION_TEMPLATE: 'Notification Template',
    ORDER_STATUS: 'Order Status',
    USER_ROLE: 'User Role',
    LOOKUP: 'Lookup',
  };
  updatedId: number | null = null;
  private highlightTimer?: Subscription;
  items: EditableLookup[] = [];
  pageNumber = 1;
  totalCount = 0;
  totalPages = 0;
  hasNextPage = false;
  isLoading = true;
  errorMessage = '';

  get hasActiveFilters(): boolean {
    return !!this.appliedFilters.search.trim() || this.appliedFilters.isActive !== null;
  }

  constructor() {
    adaptivePageSize({ row: 51 }, size => { this.filters.pageSize = size; this.scheduleFilters(); });
  }


  scheduleFilters(debounce = false): void {
    this.filterRequest?.unsubscribe();

    if (debounce) {
      this.filterRequest = timer(350)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.applyFilters());
      return;
    }

    this.applyFilters();
  }

  private applyFilters(): void {
    this.appliedFilters = { ...this.filters };
    this.loadLookups(1);
  }

  clearFilters(): void {
    this.filters = { ...this.defaults, pageSize: this.filters.pageSize };
    this.scheduleFilters();
  }


  loadLookups(page: number): void {
    if (!this.appliedFilters.pageSize) return;
    if (page < 1) {
      return;
    }

    this.listRequest?.unsubscribe();
    this.pageNumber = page;
    this.isLoading = true;
    this.errorMessage = '';
    this.changeDetector.markForCheck();

    this.listRequest = this.service.getList(page, this.appliedFilters)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isLoading = false;
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          if (!Array.isArray(response?.items)) {
            this.errorMessage = 'The lookup list could not be read.';
            return;
          }

          this.items = response.items;
          this.pageNumber = response.pageNumber;
          this.totalCount = response.totalCount;
          this.totalPages = response.totalPages;
          this.hasNextPage = response.hasNextPage;
        },
        error: (error: unknown) => {
          this.errorMessage = getApiMessage(error, 'Unable to load system lookups.');
        },
      });
  }
  editing: EditableLookup | null = null;
isSaving = false;
editError = '';


readonly editableTypes = ['LOOKUP', 'EMAIL_TEMPLATE', 'NOTIFICATION_TEMPLATE'];

isSystemLookup(type: string): boolean {
  return type === 'ORDER_STATUS' || type === 'USER_ROLE';
}

openEditor(item: EditableLookup, dialog: HTMLDialogElement): void {
  if (this.isSaving || dialog.open) {
    return;
  }

  this.editError = '';


  this.editing = {
    id: item.id,
    type: item.type,
    code: item.code,
    name: item.name,
    numericValue: item.numericValue ?? null,
    subject: item.subject ?? '',
    body: item.body ?? '',
    isActive: item.isActive,
    sortOrder: item.sortOrder,
  };

  dialog.showModal();
}

closeEditor(dialog: HTMLDialogElement): void {
  if (!this.isSaving) {
    dialog.close();
  }
}

onEditorCancel(event: Event): void {
  if (this.isSaving) {
    event.preventDefault();
  }
}

saveLookup(dialog: HTMLDialogElement): void {
  const lookup = this.editing;

  if (!dialog.open || !lookup || this.isSaving) {
    return;
  }

  const code = lookup.code.trim();
  const name = lookup.name.trim();
  const subject = lookup.subject.trim();
  const { id, type, numericValue, body, isActive, sortOrder } = lookup;

  if (!code || !name || code.length > 100 || name.length > 150 || subject.length > 300) {
    this.editError = 'Enter a valid code, name, and subject.';
    return;
  }

  if (
    sortOrder === null ||
    !this.isInt32(sortOrder) ||
    (numericValue !== null && !this.isInt32(numericValue))
  ) {
    this.editError = 'Enter whole numbers within the supported range.';
    return;
  }

  this.isSaving = true;
  this.editError = '';

  this.service.update(id, {
    type,
    code,
    name,
    numericValue,
    subject: subject || null,
    body: body || null,
    isActive,
    sortOrder,
  })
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
          this.toast.error('Lookup', getApiMessage(response, 'Unable to update the lookup.'));
          return;
        }

        this.highlightTimer?.unsubscribe();
        this.updatedId = id;
        this.highlightTimer = timer(2400).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
          this.updatedId = null;
          this.changeDetector.markForCheck();
        });
        this.toast.success('Lookup', getApiMessage(response, 'Lookup updated.'));
        dialog.close();
        this.loadLookups(1);
      },
      error: (error: unknown) => {
        this.toast.error('Lookup', getApiMessage(error, 'Unable to update the lookup.'));
      },
    });
}

private isInt32(value: number): boolean {
  return Number.isInteger(value)
    && value >= -2147483648
    && value <= 2147483647;
}
}
