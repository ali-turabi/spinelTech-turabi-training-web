import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { Toast } from './toast.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-toast',
  standalone: true,
  template: `
    <article class="notice" [attr.data-type]="toast().type"
      [style.--toast-duration]="toast().duration + 'ms'">
      <span class="icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
          stroke-linecap="round" stroke-linejoin="round">
          @switch (toast().type) {
            @case ('success') { <path d="m5 12 4 4L19 6" /> }
            @case ('error') { <path d="m7 7 10 10M17 7 7 17" /> }
            @case ('warning') { <path d="M12 8v5m0 3h.01" /><path d="M10.3 4.9 2.8 18a1.8 1.8 0 0 0 1.6 2.7h15.2a1.8 1.8 0 0 0 1.6-2.7l-7.5-13.1a1.9 1.9 0 0 0-3.4 0Z" /> }
            @case ('info') { <circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /> }
          }
        </svg>
      </span>
      <div [attr.role]="toast().type === 'error' ? 'alert' : 'status'" aria-atomic="true">
        <strong>{{ toast().title }}</strong>
        <p>{{ toast().message }}</p>
      </div>
      <button type="button" aria-label="Dismiss notification" (click)="dismissed.emit(toast().id)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
          stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>
      <span class="progress" aria-hidden="true"></span>
    </article>
  `,
  styleUrl: './toast.component.css',
})
export class ToastComponent {
  readonly toast = input.required<Toast>();
  readonly dismissed = output<number>();
}
