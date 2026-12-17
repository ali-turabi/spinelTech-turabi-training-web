import { HttpErrorResponse } from '@angular/common/http';

export function getApiMessage(result: unknown, fallback: string): string {
  if (result instanceof Error || (result instanceof HttpErrorResponse &&
      (result.status >= 500 || result.error instanceof Error))) return fallback;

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
  }

  return fallback;
}
