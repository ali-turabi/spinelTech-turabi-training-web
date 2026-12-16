import { adaptivePageSize } from '../../common/utils/adaptive-page-size';
import { ToastService } from '../../common/components/toast/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, type ElementRef, ViewChild, inject, signal, type OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { finalize, forkJoin, of, timer, type Subscription } from 'rxjs';

import { getApiMessage } from '../../common/utils/api-message';
import { ProductsService, type ProductFilters } from './services/products.service';

import { ImageManagerComponent } from '../../common/components/image-manager/image-manager.component';
import { ImageThumbnailComponent } from '../../common/components/image-thumbnail/image-thumbnail.component';

interface CategoryOption {
  id: number;
  name: string;
}

interface ProductEdit {
  id: number;
  name: string;
  description: string;
  purchasePrice: number | null;
  sellingPrice: number | null;
  stockQuantity: number | null;
  lowStockThreshold: number | null;
  categoryId: number | null;
}

function defaultFilters(): ProductFilters {
  return {
    categoryId: null,
    searchTerm: '',
    minPrice: null,
    maxPrice: null,
    stockStatus: '',
    sortBy: 'Id',
    sortDescending: false,
    pageSize: 0,
  };
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-products',
  standalone: true,
  imports: [DecimalPipe, FormsModule, ImageManagerComponent, ImageThumbnailComponent],
  templateUrl: './products.component.html',
  styleUrl: './products.component.css',
})
export class ProductsComponent implements OnInit {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  @ViewChild('productDialog', { static: true }) private productDialog!: ElementRef<HTMLDialogElement>;

  @ViewChild(ImageManagerComponent) private imageManager?: ImageManagerComponent;

  get imageUploadInProgress(): boolean {
    return this.imageManager?.busy() ?? false;
  }


  private readonly service = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);

  private listRequest?: Subscription;
  private editorRequest?: Subscription;
  private filterRequest?: Subscription;
  private appliedFilters = defaultFilters();

  filters = defaultFilters();
  products: any[] = [];
  pageNumber = 1;
  totalPages = 0;
  totalCount = 0;
  hasNextPage = false;
  isLoading = true;
  filterError = '';
  listError = '';

  readonly categoryOptions = signal<CategoryOption[]>([]);
  readonly categoryError = signal(false);
  categories: CategoryOption[] = [];
  editorId: number | null = null;
  editing: ProductEdit | null = null;
  loadingEditor = false;
  saving = false;
  editError = '';


  constructor() {
    adaptivePageSize({ row: 61 }, size => { this.filters.pageSize = size; this.scheduleFilters(); });
  }

  ngOnInit(): void {
    this.appliedFilters = { ...this.filters };
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = Number(params.get('detail'));
      if (Number.isSafeInteger(id) && id > 0) {
        const dialog = this.productDialog.nativeElement;
        if (dialog.open && this.editorId !== id && !this.saving && !this.imageUploadInProgress) dialog.close();
        this.openEditor(id, dialog);
      }
    });

    this.service.getCategories().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (Array.isArray(response?.items)) {
          this.categoryOptions.set(this.readCategories(response.items));
        } else {
          this.categoryError.set(true);
        }
      },
      error: () => this.categoryError.set(true),
    });
  }

  clearDetailLink(): void {
    if (!this.productDialog.nativeElement.open && this.route.snapshot.queryParamMap.has('detail')) {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { detail: null },
        queryParamsHandling: 'merge', replaceUrl: true });
    }
  }

  stockStatus(quantity: number | null, threshold: number | null): string {
    if (quantity === null || threshold === null) return '';
    return quantity === 0 ? 'OutOfStock' : quantity <= threshold ? 'LowStock' : 'InStock';
  }

  stockLabel(status: string): string {
    return status === 'OutOfStock' ? 'Out of stock' : status === 'LowStock' ? 'Low stock' : 'In stock';
  }

  get hasActiveFilters(): boolean {
    const { searchTerm, categoryId, minPrice, maxPrice, stockStatus } = this.appliedFilters;
    return !!searchTerm || categoryId !== null || minPrice !== null || maxPrice !== null
      || !!stockStatus;
  }

  scheduleFilters(debounce = false): void {
    this.filterRequest?.unsubscribe();

    if (!debounce) {
      this.applyFilters();
      return;
    }

    this.filterRequest = timer(350)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.applyFilters());
  }

  private applyFilters(): void {
    const { categoryId, minPrice, maxPrice } = this.filters;
    this.changeDetector.markForCheck();

    if (categoryId !== null && (!Number.isInteger(categoryId) || categoryId < 1)) {
      this.filterError = 'Enter a valid category ID.';
      return;
    }

    if ((minPrice ?? 0) < 0 || (maxPrice ?? 0) < 0) {
      this.filterError = 'Prices must be zero or greater.';
      return;
    }

    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      this.filterError = 'Minimum price must be less than or equal to maximum price.';
      return;
    }

    this.filterError = '';
    this.appliedFilters = {
      ...this.filters,
      searchTerm: this.filters.searchTerm.trim(),
    };
    this.loadProducts(1);
  }

  clearFilters(): void {
    this.filters = { ...defaultFilters(), pageSize: this.filters.pageSize };
    this.scheduleFilters();
  }

  loadProducts(page: number): void {
    if (!this.appliedFilters.pageSize) return;
    if (page < 1) {
      return;
    }

    this.listRequest?.unsubscribe();
    this.pageNumber = page;
    this.isLoading = true;
    this.listError = '';
    this.changeDetector.markForCheck();

    this.listRequest = this.service.getProducts(page, this.appliedFilters)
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
            this.listError = 'The product list could not be read.';
            return;
          }

          const lastPage = Math.max(1, response.totalPages ?? 1);

          if (response.items.length === 0 && page > lastPage) {
            this.loadProducts(lastPage);
            return;
          }

          this.products = response.items;
          this.pageNumber = response.pageNumber;
          this.totalCount = response.totalCount;
          this.totalPages = response.totalPages;
          this.hasNextPage = response.hasNextPage;
        },
        error: (error: unknown) => {
          this.listError = getApiMessage(error, 'Unable to load products.');
        },
      });
  }

  openEditor(id: number | null, dialog: HTMLDialogElement): void {
    if (dialog.open || this.saving) {
      return;
    }

    this.resetEditor();

    this.editorId = id;
    this.loadingEditor = true;
    this.changeDetector.markForCheck();
    dialog.showModal();

    this.editorRequest = forkJoin({
      product: id === null ? of(null) : this.service.getById(id),
      categoryResponse: this.service.getCategories(),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.loadingEditor = false;
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        next: ({ product, categoryResponse }) => {
          if (id !== null && (product?.id !== id || typeof product.name !== 'string')) {
            this.editError = 'The product details could not be read.';
            return;
          }

          const items: unknown = categoryResponse?.items;

          if (!Array.isArray(items)) {
            this.editError = 'The categories could not be read.';
            return;
          }

          this.categories = this.readCategories(items);
          this.categoryOptions.set(this.categories);
          this.categoryError.set(false);

          if (this.categories.length === 0) {
            this.editError = 'No categories are available. Add a category before saving a product.';
            return;
          }

          const currentCategory = this.categories.find(
            category => category.id === product?.categoryId,
          );

          this.editing = {
            id: id ?? 0,
            name: product?.name ?? '',
            description: product?.description ?? '',
            purchasePrice: product?.purchasePrice ?? null,
            sellingPrice: product?.sellingPrice ?? null,
            stockQuantity: product?.stockQuantity ?? (id === null ? 0 : null),
            lowStockThreshold: product?.lowStockThreshold ?? 10,
            categoryId: currentCategory?.id ?? null,
          };
        },
        error: (error: unknown) => {
          this.editError = getApiMessage(
            error,
            'Unable to load the product and categories.',
          );
        },
      });
  }

  closeEditor(dialog: HTMLDialogElement): void {
    if (this.saving || this.imageUploadInProgress) {
      return;
    }

    this.resetEditor();
    dialog.close();
  }

  onEditorCancel(event: Event, dialog: HTMLDialogElement): void {
    event.preventDefault();
    this.closeEditor(dialog);
  }

  saveProduct(dialog: HTMLDialogElement): void {
    const product = this.editing;

    if (!dialog.open || !product || this.saving || this.imageUploadInProgress) {
      return;
    }

    const { id, purchasePrice, sellingPrice, stockQuantity, lowStockThreshold, categoryId } = product;
    const name = product.name.trim();
    const description = product.description.trim();

    if (categoryId === null || !this.categories.some(category => category.id === categoryId)) {
      this.editError = 'Choose a category.';
      return;
    }

    if (
      !name || name.length > 100 || description.length > 500 ||
      purchasePrice === null || !Number.isFinite(purchasePrice) || purchasePrice < 0 ||
      sellingPrice === null || !Number.isFinite(sellingPrice) || sellingPrice < 0.01 ||
      stockQuantity === null || !Number.isInteger(stockQuantity) || stockQuantity < 0 ||
      lowStockThreshold === null || !Number.isInteger(lowStockThreshold) || lowStockThreshold < 0 || lowStockThreshold > 2147483647
    ) {
      this.editError = 'Enter a valid name, prices, stock quantity, and low stock threshold.';
      return;
    }

    this.saving = true;
    this.editError = '';

    this.service.save(id, {
      name,
      description: description || null,
      purchasePrice,
      sellingPrice,
      stockQuantity,
      lowStockThreshold,
      categoryId,
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.saving = false;
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          if (response?.success !== true) {
            this.toast.error('Product', getApiMessage(response, 'Unable to save the product.'));
            return;
          }

          this.toast.success('Product', getApiMessage(response, id === 0 ? 'Product created.' : 'Product updated.'));
          if (id === 0 && Number.isInteger(response.entityId)) {
            product.id = response.entityId;
            this.editorId = response.entityId;
          } else {
            this.resetEditor();
            dialog.close();
          }
          this.loadProducts(this.pageNumber);
        },
        error: (error: unknown) => {
          this.toast.error('Product', getApiMessage(error, 'Unable to save the product.'));
        },
      });
  }

  deleting = false;
  deleteError = '';
  productToDelete: { id: number; name: string } | null = null;

  openDeleteDialog(id: number, name: string, dialog: HTMLDialogElement): void {
    this.productToDelete = { id, name };
    this.deleteError = '';
    dialog.showModal();
  }

  deleteProduct(dialog: HTMLDialogElement): void {
    const product = this.productToDelete;
    if (!product || this.deleting) return;

    this.deleting = true;
    this.deleteError = '';

    this.service.delete(product.id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.deleting = false;
        this.changeDetector.markForCheck();
      }),
    ).subscribe({
      next: response => {
        if (response?.success !== true) {
          this.toast.error('Product', getApiMessage(response, 'Unable to delete the product.'));
          return;
        }
        dialog.close();
        this.toast.success('Product', 'Product deleted.');
        this.loadProducts(this.pageNumber);
      },
      error: (error: unknown) => {
        this.toast.error('Product', getApiMessage(error, 'Unable to delete the product.'));
      },
    });
  }

  updateProductThumbnail(id: number, path: string | null): void {
    this.products = this.products.map(product => product.id === id ? { ...product, primaryImagePath: path } : product);
  }

  private readCategories(items: unknown[]): CategoryOption[] {
    return items.filter((item): item is CategoryOption => {
      const category = item as Partial<CategoryOption> | null;
      return typeof category?.id === 'number' &&
        Number.isInteger(category.id) && category.id > 0 &&
        typeof category.name === 'string' && category.name.trim().length > 0;
    });
  }

  private resetEditor(): void {
    this.editorRequest?.unsubscribe();
    this.editorRequest = undefined;
    this.loadingEditor = false;
    this.categories = [];
    this.editing = null;
    this.editError = '';
  }
}
