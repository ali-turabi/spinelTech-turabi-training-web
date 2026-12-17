import { Injectable, inject, signal, type OnDestroy } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { HttpClientService } from '../../services/http-client.service';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: number;
  type: ToastType;
  title: string;
  message: string;
  duration: number;
}

interface ToastTemplate {
  code: string;
  title: string;
  message: string;
}

const fallbackMessages = {
  success: 'Action completed.',
  error: 'Unable to complete the action. Please try again.',
  warning: 'Please check before continuing.',
  info: 'There is an update.',
};

@Injectable({ providedIn: 'root' })
export class ToastService implements OnDestroy {
  private readonly api = inject(HttpClientService);
  private readonly active = signal<Toast[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 0;
  private destroyed = false;
  private templateRequest?: Promise<ToastTemplate[]>;
  private templatesExpireAt = 0;
  readonly toasts = this.active.asReadonly();

  success(message: string, title = 'Success'): void { this.show('success', message, title); }
  error(message: string, title = 'Error'): void { this.show('error', message, title); }
  warning(message: string, title = 'Warning'): void { this.show('warning', message, title); }
  info(message: string, title = 'Info'): void { this.show('info', message, title); }

  async fromTemplate(type: ToastType, code: string, values: Record<string, string | number> = {}): Promise<void> {
    const templates = await this.loadTemplates();
    const template = templates.find(row => row.code === code);
    if (template) {
      const title = this.fillPlaceholders(template.title, values);
      const message = this.fillPlaceholders(template.message, values);
      if (title && message) {
        this.show(type, message, title);
        return;
      }
    }

    if (code === 'UI_SESSION_EXPIRED') {
      this.warning('Sign in again to continue.', 'Session expired');
    } else {
      this.show(type, fallbackMessages[type], type[0].toUpperCase() + type.slice(1));
    }
  }

  refreshTemplates(): void {
    this.templateRequest = undefined;
  }

  dismiss(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.active.update(items => items.filter(item => item.id !== id));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  private loadTemplates(): Promise<ToastTemplate[]> {
    if (this.templateRequest && Date.now() < this.templatesExpireAt) return this.templateRequest;

    this.templatesExpireAt = Date.now() + 120_000;
    const request = firstValueFrom(this.api.get<ToastTemplate[]>('system-lookups/toast-templates').pipe(timeout(3000)))
      .then(rows => Array.isArray(rows) ? rows : [])
      .catch(() => {
        // Wait briefly before retrying an unavailable endpoint.
        if (this.templateRequest === request) this.templatesExpireAt = Date.now() + 15_000;
        return [];
      });
    this.templateRequest = request;
    return request;
  }

  private fillPlaceholders(text: string, values: Record<string, string | number>): string {
    if (typeof text !== 'string') return '';
    let missingValue = false;
    const result = text.replace(/\{([A-Za-z]+)\}|[{}<>]/g, (_, name) => {
      if (name && Object.prototype.hasOwnProperty.call(values, name)) return String(values[name]);
      missingValue = true;
      return '';
    });
    return missingValue ? '' : result.trim();
  }

  private show(type: ToastType, message: string, title: string): void {
    if (this.destroyed) return;
    const items = this.active();
    if (items.some(item => item.type === type && item.title === title && item.message === message)) return;

    if (items.length === 5) this.dismiss(items[0].id);
    const duration = type === 'error' ? 5000 : type === 'warning' ? 4000 : 3000;
    const id = ++this.nextId;
    this.active.update(items => [...items, { id, type, title, message, duration }]);
    this.timers.set(id, setTimeout(() => this.dismiss(id), duration));
  }
}
