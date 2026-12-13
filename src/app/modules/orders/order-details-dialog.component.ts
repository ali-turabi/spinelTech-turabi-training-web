import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';
import { ImageThumbnailComponent } from '../../common/components/image-thumbnail.component';
import { AnimatedBorderDirective } from '../../common/motion/animated-border.directive';
import { MotionChangeDirective } from '../../common/motion/motion-change.directive';
import { MotionDirective } from '../../common/motion/motion.directive';

export interface OrderDetails {
  orderDate: string;
  status: string;
  totalAmount: number;
  items: { productId: number; productName: string; productImagePath?: string | null; quantity: number; totalPrice: number }[];
}

@Component({
  selector: 'app-order-details-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, ImageThumbnailComponent, AnimatedBorderDirective, MotionChangeDirective, MotionDirective],
  templateUrl: './order-details-dialog.component.html',
  styleUrl: './order-details-dialog.component.css',
})
export class OrderDetailsDialogComponent {
  readonly detailId = input.required<number | null>();
  readonly details = input.required<OrderDetails | null>();
  readonly detailLoading = input.required<boolean>();
  readonly detailError = input.required<string>();
  readonly dismiss = output<void>();

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('orderDialog');
  private openedOrderId: number | null = null;

  constructor() {
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) return;
      const id = this.detailId();
      if (id !== null) {
        this.openedOrderId = id;
        if (!dialog.open) dialog.showModal();
      } else if (dialog.open) {
        dialog.close();
      }
    });
  }

  restoreOrderFocus(dialog: HTMLDialogElement): void {
    if (!dialog.open && this.openedOrderId !== null) {
      dialog.ownerDocument.getElementById(`view-order-${this.openedOrderId}`)?.focus({ preventScroll: true });
    }
  }

  dismissBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) this.dismiss.emit();
  }
}
