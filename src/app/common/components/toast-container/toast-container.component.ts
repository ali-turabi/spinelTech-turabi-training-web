import { ChangeDetectionStrategy, Component, ElementRef, ViewChild, effect, inject, type AfterViewInit, type OnDestroy } from '@angular/core';
import { ToastComponent } from '../toast/toast.component';
import { ToastService } from '../toast/toast.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-toast-container',
  standalone: true,
  imports: [ToastComponent],
  templateUrl: './toast-container.component.html',
  styleUrl: './toast-container.component.css',
})
export class ToastContainerComponent implements AfterViewInit, OnDestroy {
  readonly service = inject(ToastService);
  @ViewChild('stack', { static: true }) private stack?: ElementRef<HTMLElement>;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly onDialogChange = (event: Event) => {
    if (event.target instanceof HTMLDialogElement) this.syncStack(this.service.toasts().length > 0);
  };

  constructor() {
    effect(() => this.syncStack(this.service.toasts().length > 0));
  }

  ngAfterViewInit(): void {
    const document = this.host.ownerDocument;
    document.addEventListener('toggle', this.onDialogChange, true);
    document.addEventListener('close', this.onDialogChange, true);
    this.syncStack(this.service.toasts().length > 0);
  }

  ngOnDestroy(): void {
    const document = this.host.ownerDocument;
    document.removeEventListener('toggle', this.onDialogChange, true);
    document.removeEventListener('close', this.onDialogChange, true);
    this.stack?.nativeElement.remove();
  }

  private syncStack(hasToasts: boolean): void {
    const stack = this.stack?.nativeElement;
    if (!stack) return;

    const modal = Array.from(this.host.ownerDocument.querySelectorAll('dialog:modal')).at(-1);
    const container = modal ?? this.host;
    if (stack.parentElement !== container) {
      if (stack.matches(':popover-open')) stack.hidePopover();
      container.append(stack);
    }

    if (hasToasts && !stack.matches(':popover-open')) stack.showPopover();
    if (!hasToasts && stack.matches(':popover-open')) stack.hidePopover();
  }
}