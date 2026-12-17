import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { Toast } from './toast.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-toast',
  standalone: true,
  templateUrl: './toast.component.html',
  styleUrl: './toast.component.css',
})
export class ToastComponent {
  readonly toast = input.required<Toast>();
  readonly dismissed = output<number>();
}
