import { inject, Injectable } from '@angular/core';
import { HttpClientService } from '../../../common/services/http-client.service';

interface Credentials {
  email: string;
  password: string;
}

interface AccountResult {
  success: boolean;
  message: string | null;
  errors: string[];
}

interface TokenResult extends AccountResult {
  data: { accessToken: string; refreshToken: string } | null;
}

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly api = inject(HttpClientService);

  login(request: Credentials) {
    return this.api.post<TokenResult>('account/login', request);
  }

  register(request: Credentials & { fullName: string }) {
    return this.api.post<AccountResult>('account/register', request);
  }

  refreshToken(refreshToken: string) {
    return this.api.post<TokenResult>('account/refresh-token', { refreshToken });
  }

  logout(refreshToken: string, accessToken?: string) {
    const headers = accessToken ? { Authorization: 'Bearer ' + accessToken } : undefined;
    return this.api.post<AccountResult>('account/logout', { refreshToken }, headers);
  }
}
