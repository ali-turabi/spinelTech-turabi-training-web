import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, effect, inject, viewChild } from '@angular/core';
import { ToastComponent } from '../toast/toast.component';
import { ToastService } from '../toast/toast.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-toast-container',
  standalone: true,
  imports: [ToastComponent],
  template: `
    <div #stack class="stack" popover="manual" aria-label="Action notifications">
      @for (toast of service.toasts(); track toast.id) {
        <app-toast [toast]="toast" (dismissed)="service.dismiss($event)" />
      }
    </div>
  `,
  styles: `
    .stack {
      position: fixed;
      inset: .85rem .85rem auto auto;
      z-index: 3000;
      width: min(23rem, calc(100vw - 1.7rem));
      max-height: calc(100dvh - 1.7rem);
      margin: 0;
      padding: 0;
      border: 0;
      overflow: visible;
      background: transparent;
      pointer-events: none;
    }
    .stack:popover-open { display: grid; gap: .6rem; }
  `,
})
export class ToastContainerComponent {
  readonly service = inject(ToastService);
  private readonly stack = viewChild<ElementRef<HTMLElement>>('stack');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly lifetime = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const document = this.host.ownerDocument;
      const syncDialog = (event: Event) => {
        if (event.target instanceof HTMLDialogElement) this.syncStack();
      };
      document.addEventListener('toggle', syncDialog, true);
      document.addEventListener('close', syncDialog, true);
      this.lifetime.onDestroy(() => {
        document.removeEventListener('toggle', syncDialog, true);
        document.removeEventListener('close', syncDialog, true);
        this.stack()?.nativeElement.remove();
      });
    });
    effect(() => this.syncStack());
  }

  private syncStack(): void {
    const active = this.service.toasts();
    const stack = this.stack()?.nativeElement;
    if (!stack) return;

    const modal = Array.from(this.host.ownerDocument.querySelectorAll('dialog:modal')).at(-1);
    const container = modal ?? this.host;
    if (stack.parentElement !== container) {
      if (stack.matches(':popover-open')) stack.hidePopover();
      container.append(stack);
    }

    if (active.length && !stack.matches(':popover-open')) stack.showPopover();
    if (!active.length && stack.matches(':popover-open')) stack.hidePopover();
  }
}