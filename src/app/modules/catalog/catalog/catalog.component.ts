import { skip, timeout as catalogTimeout } from 'rxjs';
import { adaptivePageSize } from '../../../common/utils/adaptive-page-size';
import { ToastService } from '../../../common/components/toast/toast.service';
import { ActivatedRoute } from '@angular/router';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, computed, inject, signal, type OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import { ShopService } from '../services/shop.service';
import type { ProductImage } from '../../../common/services/image-api.service';
import { getApiMessage } from '../../../common/utils/api-message';
import { finalize, timer, type Subscription } from 'rxjs';
import { ImageThumbnailComponent } from '../../../common/components/image-thumbnail/image-thumbnail.component';
import { HttpClientService } from '../../../common/services/http-client.service';

interface CatalogProduct {
  categoryName?: string;
  description?: string | null;
  id: number;
  name: string;
  sellingPrice: number;
  stockQuantity: number;
  primaryImagePath: string | null;
}

interface CatalogPage {
  hasNextPage: boolean;
  items: CatalogProduct[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-catalog',
  imports: [NgTemplateOutlet, DecimalPipe, ImageThumbnailComponent, FormsModule],
  templateUrl: './catalog.component.html',
  styleUrls: ['./catalog.component.css', '../styles/catalog-cards.css', '../styles/catalog-results.css', '../styles/catalog-filters.css', '../styles/catalog-categories.css'],
})
export class CatalogComponent implements OnInit {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly shop = inject(ShopService);
  private galleryRequest?: Subscription;
  private readonly api = inject(HttpClientService);
  private readonly lifetime = inject(DestroyRef);
  readonly products = signal<CatalogProduct[]>([]);
  readonly page = signal(1);
  readonly totalCount = signal(0);
  readonly totalPages = signal(0);
  readonly hasNext = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');

  private addFeedback?: Subscription;
  readonly addedId = signal<number | null>(null);
  readonly addingId = signal<number | null>(null);
  readonly selected = signal<CatalogProduct | null>(null);
  readonly galleryIndex = signal(0);
  readonly galleryZoom = signal(false);
  readonly galleryPaths = computed(() => {
    const primary = this.selected()?.primaryImagePath;
    return [...new Set([
      ...(primary ? [primary] : []),
      ...this.images().map(image => image.imagePath),
    ])];
  });
  readonly images = signal<ProductImage[]>([]);
  readonly galleryLoading = signal(false);
  readonly galleryError = signal('');

  categoryIcon(name: string): string {
    const icons = [
      [/wheel|tire|tyre|lifting/i, 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v5m0 8v5M3 12h5m8 0h5'],
      [/tool|workshop/i, 'M14 6a4 4 0 0 0-5 5L3 17l4 4 6-6a4 4 0 0 0 5-5l-3 3-3-3 2-4Z'],
      [/diagnostic/i, 'M3 5h18v12H3zM7 12h3l2-4 2 6 2-2h2m-9 8h6'],
      [/light|electrical/i, 'm14 2-9 12h6l-1 8 9-12h-6z'],
      [/battery|charg/i, 'M4 7h16v12H4zM7 4v3m10-3v3M7 13h4m4 0h3m-1.5-1.5v3'],
      [/tow|trailer/i, 'M3 15h13v-5h-4l-2-3H3zm13 0h5m-15 0v3m7-3v3'],
      [/clean|detail|care/i, 'm12 2 2.5 6.5L21 11l-6.5 2.5L12 20l-2.5-6.5L3 11l6.5-2.5zm7 14v5m-2.5-2.5h5'],
      [/engine|drive/i, 'M4 9h4l2-3h5l2 3h4v8h-4l-2 2H8l-2-3H4zm-3 1v6m9-13h6'],
    ] as const;
    return icons.find(([pattern]) => pattern.test(name))?.[1] ?? 'M4 5h6l2 2h8v12H4z';
  }

  slideCategories(track: HTMLElement, direction: number): void {
    const target = track.scrollLeft + direction * track.clientWidth * .75;
    track.scrollTo({ left: target < track.clientWidth * .25 ? 0 : target,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  changePrice(control: HTMLInputElement, bound: 'min' | 'max'): void {
    const fallback = bound === 'min' ? 0 : 500;
    const value = Number.isFinite(control.valueAsNumber)
      ? Math.round(control.valueAsNumber)
      : fallback;

    if (bound === 'min') {
      this.minPrice = Math.max(0, Math.min(value, (this.maxPrice ?? 500) - 1));
      control.value = String(this.minPrice);
    } else {
      const upper = Math.min(500, Math.max(value, this.minPrice + 1));
      this.maxPrice = upper === 500 ? null : upper;
      control.value = this.maxPrice === null && control.type === 'number' ? '' : String(upper);
    }
    this.scheduleSearch(this.search);
  }

  resetPanel(icon: Element): void {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      icon.getAnimations().forEach(animation => animation.cancel());
      icon.animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 420, easing: 'ease-out' });
    }
    this.clearFilters();
  }

  setStockOnly(enabled: boolean): void {
    this.inStockOnly = enabled;
    this.load(1);
  }

  private cartFailure(message: string): void {
    if (/stock/i.test(message)) this.toast.warning('Insufficient stock', message);
    else this.toast.error('Could not add to cart', message);
  }

  add(product: CatalogProduct, source: HTMLElement): void {
    if (this.addingId() !== null) return;
    if (product.stockQuantity <= 0) {
      this.toast.warning('Out of stock', 'This product is currently unavailable.');
      return;
    }
    this.addFeedback?.unsubscribe();
    this.addedId.set(null);
    this.addingId.set(product.id);
    this.shop.add(product.id).pipe(takeUntilDestroyed(this.lifetime), finalize(() => this.addingId.set(null)))
      .subscribe({
        next: result => {
          if (result.success) {
            this.toast.success('Added to cart', `${product.name} was added to your cart.`);
            this.addedId.set(product.id);
            this.addFeedback = timer(1500).pipe(takeUntilDestroyed(this.lifetime))
              .subscribe(() => this.addedId.set(null));
            this.flyToCart(source);
            source.closest('dialog')?.close();
          }
          else this.cartFailure(getApiMessage(result, 'Could not add this product.'));
        },
        error: error => this.cartFailure(getApiMessage(error, 'Could not add this product.')),
      });
  }

  private flyToCart(source: HTMLElement): void {
    if (!source.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const image = source.closest('article, dialog')?.querySelector<HTMLImageElement>('.catalog-image img, .gallery-main img');
    const cart = document.querySelector<HTMLElement>('.shop-links a[href="/shop/cart"]');
    if (!image || !cart) return;

    const start = image.getBoundingClientRect();
    const end = cart.getBoundingClientRect();
    const flying = document.createElement('img');
    flying.src = image.currentSrc;
    flying.alt = '';
    flying.className = 'catalog-flying-image';
    flying.setAttribute('aria-hidden', 'true');
    Object.assign(flying.style, {
      position: 'fixed', left: start.left + 'px', top: start.top + 'px',
      width: start.width + 'px', height: start.height + 'px',
      zIndex: '1100', pointerEvents: 'none', borderRadius: '1rem', objectFit: 'contain',
      filter: 'drop-shadow(0 0 14px #38bdf8)',
    });
    document.body.append(flying);
    const dx = end.left + end.width / 2 - start.left - start.width / 2;
    const dy = end.top + end.height / 2 - start.top - start.height / 2;
    const animation = flying.animate([
      { transform: 'scale(1)', opacity: 1 },
      { transform: `translate(${dx * .55}px, ${dy * .6 - 35}px) scale(.45)`, opacity: .95 },
      { transform: `translate(${dx}px, ${dy}px) scale(.08)`, opacity: .2 },
    ], { duration: 560, easing: 'cubic-bezier(.3,.15,.35,1)' });
    animation.finished.then(() => {
      if (cart.isConnected) cart.animate([{ scale: '1' }, { scale: '1.2' }, { scale: '1' }], 350);
    }).catch(() => {}).finally(() => flying.remove());
    const unregister = this.lifetime.onDestroy(() => { animation.cancel(); flying.remove(); });
    void animation.finished.then(unregister, unregister);
  }

  openGallery(product: CatalogProduct, dialog: HTMLDialogElement): void {
    this.galleryRequest?.unsubscribe();
    this.selected.set(product);
    this.selectGalleryImage(0);
    this.images.set([]);
    this.galleryError.set('');
    this.galleryLoading.set(true);
    if (!dialog.open) dialog.showModal();
    this.galleryRequest = this.shop.gallery(product.id)
      .pipe(takeUntilDestroyed(this.lifetime), finalize(() => this.galleryLoading.set(false)))
      .subscribe({
        next: result => {
          if (result.success && Array.isArray(result.data)) this.images.set(result.data);
          else this.galleryError.set(getApiMessage(result, 'Could not load images.'));
        },
        error: error => this.galleryError.set(getApiMessage(error, 'Could not load images.')),
      });
  }


  selectGalleryImage(index: number): void {
    this.galleryIndex.set(index);
    this.galleryZoom.set(false);
  }

  moveGallery(step: number): void {
    const count = this.galleryPaths().length;
    if (count > 1) this.selectGalleryImage((this.galleryIndex() + step + count) % count);
  }

  closeGalleryBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  }

  closeGallery(): void {
    this.galleryRequest?.unsubscribe();

  }

  private listRequest?: Subscription;
  private searchRequest?: Subscription;
  readonly categoryError = signal(false);
  readonly categories = signal<{id: number; name: string; imagePath?: string | null}[]>([]);
  search = '';
  categoryId: number | null = null;
  sort = '';
  minPrice = 0;
  maxPrice: number | null = null;
  inStockOnly = false;
  readonly listView = signal(false);
  readonly filterDrawerOpen = signal(false);

  pageSize = 0;

  constructor() {
    adaptivePageSize({ row: 270, columns: true }, size => {
      const pageSize = Math.max(12, Math.min(16, size));
      if (pageSize === this.pageSize) return;
      this.pageSize = pageSize;
      this.changeDetector.markForCheck();
      this.load(1);
    });
  }
  ngOnInit(): void {
    this.search = this.route.snapshot.queryParamMap.get('search') ?? '';
    this.route.queryParamMap.pipe(skip(1), takeUntilDestroyed(this.lifetime)).subscribe(params => {
      this.search = params.get('search') ?? '';
      this.changeDetector.markForCheck();
      this.load(1);
    });
    this.route.fragment.pipe(takeUntilDestroyed(this.lifetime)).subscribe(() => this.scrollToCategories());
    this.api.get('categories', new HttpParams().set('pageNumber', -1))
      .pipe(takeUntilDestroyed(this.lifetime))
      .subscribe({ next: result => { this.categories.set(result.items); this.scrollToCategories(); }, error: () => this.categoryError.set(true) });
  }

  private scrollToCategories(): void {
    if (this.route.snapshot.fragment !== 'shop-categories') return;
    requestAnimationFrame(() => document.getElementById('shop-categories')?.scrollIntoView({ block: 'nearest' }));
  }

  get hasFilters(): boolean {
    return !!this.search.trim() || this.categoryId !== null || !!this.sort || this.minPrice > 0 || this.maxPrice !== null || this.inStockOnly;
  }

  scheduleSearch(value: string): void {
    this.search = value;
    this.searchRequest?.unsubscribe();
    this.searchRequest = timer(300).pipe(takeUntilDestroyed(this.lifetime)).subscribe(() => this.load(1));
  }

  browseCategory(id: number, resultsStart: HTMLElement): void {
    this.categoryId = this.categoryId === id ? null : id;
    resultsStart.focus({ preventScroll: true });
    resultsStart.scrollIntoView({ block: 'start', behavior: 'instant' });
    this.load(1);
  }

  clearFilters(): void {
    this.search = this.sort = '';
    this.minPrice = 0;
    this.maxPrice = null;
    this.inStockOnly = false;
    this.categoryId = null;
    this.load(1);
  }

  changePage(page: number, viewport: HTMLElement): void {
    if (this.loading() || page < 1 || (page > this.page() && !this.hasNext())) return;

    viewport.focus({ preventScroll: true });
    viewport.scrollIntoView({ block: 'start', behavior: 'instant' });
    this.load(page);
  }

  load(page: number): void {
    if (!this.pageSize) return;
    if (page < 1) return;
    this.searchRequest?.unsubscribe();
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    let params = new HttpParams().set('pageNumber', page).set('pageSize', this.pageSize)
      .set('searchTerm', this.search.trim())
      .set('sortBy', this.sort === 'name' ? 'name' : this.sort === 'low' || this.sort === 'high' ? 'price' : 'id')
      .set('sortDescending', this.sort === 'high' || this.sort === 'newest');
    if (this.categoryId !== null) params = params.set('categoryId', this.categoryId);
    if (this.minPrice > 0) params = params.set('minPrice', this.minPrice);
    if (this.maxPrice !== null) params = params.set('maxPrice', this.maxPrice);
    if (this.inStockOnly) params = params.set('inStockOnly', true);
    this.listRequest = this.api.get('catalog', params)
      .pipe(catalogTimeout(12000), takeUntilDestroyed(this.lifetime), finalize(() => this.loading.set(false)))
      .subscribe({
        next: (result: CatalogPage) => {
          if (
            !Array.isArray(result.items) ||
            !Number.isInteger(result.totalCount) ||
            result.totalCount < 0 ||
            !Number.isInteger(result.pageNumber) ||
            result.pageNumber < 1 ||
            !Number.isInteger(result.totalPages) ||
            result.totalPages < 0 ||
            typeof result.hasNextPage !== 'boolean'
          ) {
            this.products.set([]);
            this.error.set('The catalog response was invalid. Please try again.');
            return;
          }
          this.products.set(result.items);
          this.page.set(result.pageNumber);
          this.totalCount.set(result.totalCount);
          this.totalPages.set(result.totalPages);
          this.hasNext.set(result.hasNextPage);
        },
        error: error => { this.error.set(getApiMessage(error, 'Could not load the catalog.')); },
      });
  }
}
