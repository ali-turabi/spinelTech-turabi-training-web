import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { timer, type Subscription } from 'rxjs';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  type: ToastType;
  title: string;
  message: string;
  duration: number;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly active = signal<Toast[]>([]);
  private readonly destroyRef = inject(DestroyRef);
  private readonly timers = new Map<number, Subscription>();
  readonly toasts = this.active.asReadonly();
  private nextId = 0;

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timeout of this.timers.values()) timeout.unsubscribe();
      this.timers.clear();
    });
  }

  success(title: string, message: string): void { this.show('success', title, message); }
  error(title: string, message: string): void { this.show('error', title, message); }
  warning(title: string, message: string): void { this.show('warning', title, message); }
  info(title: string, message: string): void { this.show('info', title, message); }

  dismiss(id: number): void {
    this.clearTimer(id);
    this.active.update(items => items.filter(item => item.id !== id));
  }

  private show(type: ToastType, title: string, message: string): void {
    let toast: Toast | undefined;
    let evicted: Toast | undefined;

    this.active.update(items => {
      if (items.some(item => item.type === type && item.title === title && item.message === message)) return items;
      const duration = type === 'error' ? 5000 : type === 'warning' ? 4000 : 3000;
      toast = { id: ++this.nextId, type, title, message, duration };
      const next = [...items, toast];
      if (next.length > 5) evicted = next.shift();
      return next;
    });

    if (!toast) return;
    const activeToast = toast;
    if (evicted) this.clearTimer(evicted.id);

    const timeout = timer(activeToast.duration).subscribe(() => this.dismiss(activeToast.id));
    this.timers.set(activeToast.id, timeout);
  }

  private clearTimer(id: number): void {
    this.timers.get(id)?.unsubscribe();
    this.timers.delete(id);
  }
}
