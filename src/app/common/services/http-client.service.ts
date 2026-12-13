import { HttpClient } from '@angular/common/http';
import type { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class HttpClientService {
  private readonly http = inject(HttpClient);
readonly baseUrl = 'http://localhost:5090/api';
  get(path: string, params?: HttpParams): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/${path}`, { params });
  }

  getBlob(path: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${path}`, { responseType: 'blob' });
  }

  upload(path: string, form: FormData) {
    return this.http.post<any>(`${this.baseUrl}/${path}`, form, { observe: 'events', reportProgress: true });
  }


  post(path: string, body: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/${path}`, body);
  }
}