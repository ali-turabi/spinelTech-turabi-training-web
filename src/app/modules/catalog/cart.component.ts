import { ToastService } from '../../common/components/toast/toast.service';
import { AnimatedBorderDirective } from '../../common/motion/animated-border.directive';
import { MotionChangeDirective } from '../../common/motion/motion-change.directive';
import { MotionDirective } from '../../common/motion/motion.directive';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal, type OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { concatMap, finalize, from, map, timer, toArray, type Observable } from 'rxjs';
import { ImageThumbnailComponent } from '../../common/components/image-thumbnail.component';
import { getApiMessage } from '../../common/utils/api-message';
import { ShopService } from './services/shop.service';

interface CartItem { id: number; productId: number; productName: string; productImagePath: string | null; quantity: number; unitPrice: number; totalPrice: number; }
interface Cart { items: CartItem[]; totalAmount: number; }

@Component({
  standalone: true,
  imports: [AnimatedBorderDirective, MotionDirective, MotionChangeDirective, DecimalPipe, RouterLink, ImageThumbnailComponent, NgTemplateOutlet],
  styleUrl: './cart.component.css',
  templateUrl: './cart.component.html',
})
export class CartComponent implements OnInit {
  private readonly toast = inject(ToastService);
  private readonly shop = inject(ShopService);
  private readonly lifetime = inject(DestroyRef);
  private readonly router = inject(Router);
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
      this.toast.warning('Invalid quantity', 'Enter a whole quantity of at least 1.');
      return;
    }
    this.run(this.shop.update(item.id, item.productId, quantity), 'Quantity updated', () => this.load());
  }

  remove(id: number): void {
    this.run(this.shop.remove(id), 'Item removed', () => this.refreshAfterRemoval([id]));
  }

  clearCart(): void {
    const ids = this.cart()?.items.map(item => item.id) ?? [];
    if (!ids.length || this.busy() || this.loading()) return;

    // Reuse the existing item removal endpoint and reload even if only part of the cart was cleared.
    this.busy.set(true);
    from(ids).pipe(
      concatMap(id => this.shop.remove(id).pipe(map(result => {
        if (!result.success) throw result;
        return id;
      }))),
      toArray(),
      takeUntilDestroyed(this.lifetime),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: removed => {
        this.toast.success('Cart cleared', 'All items were removed from your cart.');
        this.refreshAfterRemoval(removed);
      },
      error: error => {
        this.toast.error('Could not clear cart', getApiMessage(error, 'Some items may still be in your cart.'));
        this.load();
      },
    });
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
    if (!this.cart()?.items.length) { this.toast.warning('Cart is empty', 'Add a product before checkout.'); return; }
    this.run(this.shop.checkout(), 'Order placed', id => {
      void this.router.navigate(['/shop/orders'], { queryParams: { detail: id }, state: { confirmedCheckout: true } });
    });
  }

  private cartFailure(message: string): void {
    if (/out of stock|currently unavailable/i.test(message)) this.toast.warning('Out of stock', message);
    else if (/stock/i.test(message)) this.toast.warning('Insufficient stock', message);
    else this.toast.error('Cart action failed', message);
  }

  private run(request: Observable<{ success: boolean; entityId?: number }>, title: string, success: (id?: number) => void): void {
    if (this.busy() || this.loading()) return;
    this.error.set('');
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.lifetime), finalize(() => this.busy.set(false)))
      .subscribe({
        next: result => {
          if (result.success) {
            this.toast.success(title, getApiMessage(result, 'Your changes were saved.'));
            success(result.entityId);
          }
          else this.cartFailure(getApiMessage(result, 'Could not update your cart.'));
        },
        error: error => this.cartFailure(getApiMessage(error, 'Could not update your cart.')),
      });
  }
}



