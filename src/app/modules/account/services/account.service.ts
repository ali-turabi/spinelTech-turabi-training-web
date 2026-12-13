import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

import { HttpClientService } from '../../../common/services/http-client.service';

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(HttpClientService);
  private readonly accountPath = 'account';

  login(request: any): Observable<any> {
    return this.api.post(`${this.accountPath}/login`, request);
  }

  register(request: any): Observable<any> {
    return this.api.post(`${this.accountPath}/register`, request);
  }
refreshToken(refreshToken: string): Observable<any> {
  return this.api.post(`${this.accountPath}/refresh-token`, { refreshToken });
}
logout(refreshToken: string, accessToken?: string): Observable<any> {
  if (accessToken) {
    return this.http.post(this.api.baseUrl + '/account/logout', { refreshToken }, {
      headers: { Authorization: 'Bearer ' + accessToken },
    });
  }
  return this.api.post(`${this.accountPath}/logout`, { refreshToken });
}
}
