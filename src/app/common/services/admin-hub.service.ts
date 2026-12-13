import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { HubConnectionBuilder, LogLevel, type HubConnection } from '@microsoft/signalr';
import { firstValueFrom } from 'rxjs';
import { SessionRefreshService } from './session-refresh.service';
import { AuthSessionService } from './auth-session.service';
import { HttpClientService } from './http-client.service';

@Injectable()
export class AdminHubService {
  private readonly session = inject(AuthSessionService);
  private readonly api = inject(HttpClientService);
  private readonly refresh = inject(SessionRefreshService);
  private readonly lifecycle = inject(DestroyRef);

  connect(path: string, register: (hub: HubConnection, isCurrent: () => boolean) => void,
    connected: (reconnected: boolean) => void) {
    const status = signal<'connecting' | 'connected' | 'offline'>('connecting');
    const version = this.session.sessionVersion;
    let stopped = false;
    let needsCatchUp = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const isCurrent = () => !stopped && this.session.sessionVersion === version;
    const hub = new HubConnectionBuilder()
      .withUrl(new URL(path, this.api.baseUrl).href, {
        accessTokenFactory: async () => {
          const token = this.session.getAccessToken();
          if (isCurrent() && token && this.isExpired(token)) {
            await firstValueFrom(this.refresh.refresh(token));
          }

          const current = this.session.getAccessToken();
          if (!isCurrent() || !current) {
            throw new Error('The admin session has ended.');
          }
          return current;
        },
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.None)
      .build();

    register(hub, isCurrent);
    const ready = () => {
      if (isCurrent()) {
        status.set('connected');
        const reconnected = needsCatchUp;
        needsCatchUp = true;
        connected(reconnected);
      }
    };
    const retryStart = () => {
      if (isCurrent()) {
        needsCatchUp = true;
        status.set('offline');
        clearTimeout(retry);
        retry = setTimeout(start, 5000);
      }
    };
    const start = () => {
      if (isCurrent()) {
        status.set('connecting');
        void hub.start().then(ready, retryStart);
      }
    };
    hub.onreconnecting(() => status.set('connecting'));
    hub.onreconnected(ready);
    hub.onclose(retryStart);
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(retry);
      void hub.stop().catch(() => {});
    };
    const sessionChange = this.session.sessionChanges.subscribe(stop);
    this.lifecycle.onDestroy(() => { sessionChange.unsubscribe(); stop(); });

    start();
    return status.asReadonly();
  }

  private isExpired(token: string): boolean {
    try {
      const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const { exp } = JSON.parse(atob(encoded));
      return typeof exp === 'number' && exp * 1000 <= Date.now();
    } catch {
      return false;
    }
  }
}
