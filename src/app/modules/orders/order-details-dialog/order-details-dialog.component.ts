import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, Input, ViewChild, input, output, type AfterViewInit, type OnChanges } from '@angular/core';
import { ImageThumbnailComponent } from '../../../common/components/image-thumbnail/image-thumbnail.component';

export interface OrderDetails {
  orderDate: string;
  status: string;
  totalAmount: number;
  items: { productId: number; productName: string; productImagePath?: string | null; quantity: number; totalPrice: number }[];
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-order-details-dialog',
  standalone: true,
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, ImageThumbnailComponent],
  templateUrl: './order-details-dialog.component.html',
  styleUrl: './order-details-dialog.component.css',
})
export class OrderDetailsDialogComponent implements OnChanges, AfterViewInit {
  @Input({ required: true }) detailId: number | null = null;
  readonly details = input.required<OrderDetails | null>();
  readonly detailLoading = input.required<boolean>();
  readonly detailError = input.required<string>();
  readonly dismiss = output<void>();

  @ViewChild('orderDialog') private dialog?: ElementRef<HTMLDialogElement>;
  private openedOrderId: number | null = null;

  ngOnChanges(): void { this.updateDialog(); }
  ngAfterViewInit(): void { this.updateDialog(); }

  private updateDialog(): void {
    const dialog = this.dialog?.nativeElement;
    if (!dialog) return;

    if (this.detailId === null) {
      if (dialog.open) dialog.close();
    } else {
      this.openedOrderId = this.detailId;
      if (!dialog.open) dialog.showModal();
    }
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
