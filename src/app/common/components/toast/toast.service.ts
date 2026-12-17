import { ToastTemplates, type Values } from './toast-templates.service';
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

  private readonly templates = inject(ToastTemplates);

  success(code: string, values: Values = {}): void { this.notify('success', code, values); }
  error(code: string, values: Values = {}): void { this.notify('error', code, values); }
  warning(code: string, values: Values = {}): void { this.notify('warning', code, values); }

  // The command already substituted values from the same snapshot as the saved notifications.
  resolvedSuccess(title: string, message: string): void { this.show('success', title, message); }

  // SignalR carries an already resolved, persisted snapshot.
  info(title: string, message: string): void { this.show('info', title, message); }

  private notify(type: Exclude<ToastType, 'info'>, code: string, values: Values): void {
    this.templates.resolve(code, values).subscribe(text => {
      if (text) return this.show(type, text.title, text.message);
      // Last resort when offline or during a rolling deployment.
      if (code === 'UI_SESSION_EXPIRED') return this.show(type, 'Session expired', 'Sign in again to continue.');
      if (type === 'success') return this.show(type, 'Success', 'Action completed.');
      if (type === 'warning') return this.show(type, 'Warning', 'Please check before continuing.');
      this.show(type, 'Error', 'Unable to complete the action. Please try again.');
    });
  }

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
