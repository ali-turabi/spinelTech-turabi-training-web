import { HttpErrorResponse } from '@angular/common/http';

export function getApiMessage(result: unknown, fallback: string): string {
  if (result instanceof HttpErrorResponse && result.status >= 500) return fallback;

  const body: unknown =
    result instanceof HttpErrorResponse ? result.error : result;

  if (typeof body === 'object' && body !== null) {
    const message = 'message' in body ? body.message : 'Message' in body ? body.Message : undefined;
    const rawErrors = 'errors' in body ? body.errors : 'Errors' in body ? body.Errors : undefined;
    const errors = Array.isArray(rawErrors)
      ? rawErrors
      : typeof rawErrors === 'object' && rawErrors !== null
        ? Object.values(rawErrors).flatMap(value => Array.isArray(value) ? value : [value])
        : [rawErrors];
    const messages = errors.filter((error): error is string => typeof error === 'string' && !!error.trim());

    if (typeof message === 'string' && message.trim()) {
      return messages.length ? `${message} (${messages.join('; ')})` : message;
    }
    if (messages.length) return messages.join('; ');
  }

  if (result instanceof HttpErrorResponse) {
    if (result.status === 401) return 'Your session has expired. Sign in and try again.';
    if (result.status === 403) return 'Your account does not have permission to do that.';
    if (result.status === 0) return 'Could not reach the server. Check your connection and try again.';

    // ASP.NET validation errors may use Problem Details instead of the app's message field.
    if (result.status >= 400 && result.status < 500 && typeof body === 'object' && body !== null) {
      if ('errors' in body && typeof body.errors === 'object' && body.errors !== null) {
        const errors = Array.isArray(body.errors) ? body.errors : Object.values(body.errors).flat();
        const message = errors.find(error => typeof error === 'string' && error.trim());
        if (typeof message === 'string') return message;
      }
      if ('detail' in body && typeof body.detail === 'string' && body.detail.trim()) return body.detail;
      if ('title' in body && typeof body.title === 'string' && body.title.trim()) return body.title;
    }
  }

  return fallback;
}
