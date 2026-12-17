import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay, timeout } from 'rxjs';
import { HttpClientService } from '../../services/http-client.service';

interface Template { code: string; title: string; message: string }
export type Values = Readonly<Record<string, string | number>>;

export function renderTemplate(row: Template | undefined, values: Values) {
  if (!row || typeof row.title !== 'string' || typeof row.message !== 'string') return null;
  const replace = (text: string) => {
    let valid = !!text.trim();
    const result = text.replace(/\{([A-Za-z]+)\}|[{}<>]/g, (_, key?: string) => {
      if (key && Object.prototype.hasOwnProperty.call(values, key)) return String(values[key]);
      valid = false;
      return '';
    });
    return valid ? result : null;
  };
  const title = replace(row.title);
  const message = replace(row.message);
  // ToastComponent uses Angular text interpolation, never innerHTML.
  return title && message ? { title, message } : null;
}

@Injectable({ providedIn: 'root' })
export class ToastTemplates {
  private readonly api = inject(HttpClientService);
  private cached?: Observable<Map<string, Template>>;
  private expires = 0;

  invalidate(): void { this.cached = undefined; }

  resolve(code: string, values: Values) {
    if (!this.cached || Date.now() >= this.expires) {
      this.expires = Date.now() + 120_000;
      const request = this.api.get<Template[]>('system-lookups/toast-templates').pipe(
        timeout(3000),
        map(rows => new Map(rows.map(row => [row.code, row]))),
        catchError(() => {
          // Cache failure briefly. Reporting it through ToastService would recurse.
          if (this.cached === request) this.expires = Date.now() + 15_000;
          return of(new Map<string, Template>());
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
      this.cached = request;
    }
    return this.cached.pipe(map(rows => renderTemplate(rows.get(code), values)));
  }
}
