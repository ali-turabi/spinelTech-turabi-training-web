import { HttpClient } from '@angular/common/http';
import type { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class HttpClientService {
  private readonly http = inject(HttpClient);
  readonly baseUrl = 'http://localhost:5090/api';
  get<T = any>(path: string, params?: HttpParams, headers?: Record<string, string>): Observable<T> {
    return this.http.get<T>(`${this.baseUrl}/${path}`, { params, headers });
  }

  upload<T>(path: string, form: FormData) {
    return this.http.post<T>(`${this.baseUrl}/${path}`, form, { observe: 'events', reportProgress: true });
  }

  post<T = any>(path: string, body: unknown, headers?: Record<string, string>): Observable<T> {
    return this.http.post<T>(`${this.baseUrl}/${path}`, body, { headers });
  }
}