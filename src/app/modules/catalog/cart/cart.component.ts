import { ToastService } from '../../../common/components/toast/toast.service';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, type OnDestroy, type OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize, firstValueFrom, timer, type Observable } from 'rxjs';
import { ImageThumbnailComponent } from '../../../common/components/image-thumbnail/image-thumbnail.component';
import { getApiMessage } from '../../../common/utils/api-message';
import { ShopService, type Cart, type CartItem } from '../services/shop.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [DecimalPipe, RouterLink, ImageThumbnailComponent, NgTemplateOutlet],
  styleUrl: './cart.component.css',
  templateUrl: './cart.component.html',
})
export class CartComponent implements OnInit, OnDestroy {
  private readonly toast = inject(ToastService);
  private readonly shop = inject(ShopService);
  private readonly lifetime = inject(DestroyRef);
  private readonly router = inject(Router);
  private destroyed = false;
  readonly cart = signal<Cart | null>(null);
  readonly leaving = signal<ReadonlySet<number>>(new Set());
  readonly itemCount = computed(() => (this.cart()?.items ?? []).reduce((count, item) => count + item.quantity, 0));
  readonly search = signal('');
  readonly matchingItems = computed(() => (this.cart()?.items ?? []).filter(item =>
    item.productName.toLowerCase().includes(this.search().trim().toLowerCase())));
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');

  ngOnInit(): void { this.load(); }
  ngOnDestroy(): void { this.destroyed = true; }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.shop.cart().pipe(takeUntilDestroyed(this.lifetime), finalize(() => { this.loading.set(false); this.leaving.set(new Set()); }))
      .subscribe({
        next: value => this.cart.set(value),
        error: error => this.error.set(getApiMessage(error, 'Could not load your cart.')),
      });
  }

  update(item: CartItem, quantity: number): void {
    if (!Number.isInteger(quantity) || quantity < 1) {
      this.toast.fromTemplate('warning', 'UI_INVALID_QUANTITY');
      return;
    }
    this.run(this.shop.update(item.id, item.productId, quantity), 'UI_QUANTITY_UPDATED', () => this.load());
  }

  remove(id: number): void {
    this.run(this.shop.remove(id), 'UI_ITEM_REMOVED', () => this.refreshAfterRemoval([id]));
  }

  async clearCart(): Promise<void> {
    const ids = this.cart()?.items.map(item => item.id) ?? [];
    if (!ids.length || this.busy() || this.loading()) return;

    // The API removes one item at a time.
    this.busy.set(true);
    try {
      for (const id of ids) {
        const result = await firstValueFrom(
          this.shop.remove(id).pipe(takeUntilDestroyed(this.lifetime)),
          { defaultValue: null },
        );
        if (!result || this.destroyed) return; // The page or session ended during the request.
        if (!result.success) throw new Error('Cart removal failed.');
      }
      void this.toast.fromTemplate('success', 'UI_CART_CLEARED');
      this.refreshAfterRemoval(ids);
    } catch {
      if (this.destroyed) return;
      void this.toast.fromTemplate('error', 'UI_CART_CLEAR_FAILED');
      this.load();
    } finally {
      this.busy.set(false);
    }
  }

  private refreshAfterRemoval(ids: number[]): void {
    this.loading.set(true);
    this.leaving.set(new Set(ids));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timer(reducedMotion ? 0 : 220).pipe(takeUntilDestroyed(this.lifetime)).subscribe(() => {
      this.load();
    });
  }

  checkout(): void {
    if (!this.cart()?.items.length) {
      this.toast.fromTemplate('warning', 'UI_CART_EMPTY');
      return;
    }
    this.run(this.shop.checkout(), 'UI_ORDER_PLACED', id => {
      void this.router.navigate(['/shop/orders'], { queryParams: { detail: id }, state: { confirmedCheckout: true } });
    });
  }

  private cartFailure(message: string): void {
    if (/out of stock|currently unavailable/i.test(message)) this.toast.fromTemplate('warning', 'UI_OUT_OF_STOCK');
    else if (/stock/i.test(message)) this.toast.fromTemplate('warning', 'UI_INSUFFICIENT_STOCK');
    else this.toast.fromTemplate('error', 'UI_CART_FAILED');
  }

  private run(request: Observable<{ success: boolean; entityId: number | null }>, code: string, success: (id?: number) => void): void {
    if (this.busy() || this.loading()) return;
    this.error.set('');
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.lifetime), finalize(() => this.busy.set(false)))
      .subscribe({
        next: result => {
          if (result.success) {
            this.toast.fromTemplate('success', code);
            success(result.entityId ?? undefined);
          }
          else this.cartFailure(getApiMessage(result, ''));
        },
        error: error => this.cartFailure(getApiMessage(error, '')),
      });
  }
}



