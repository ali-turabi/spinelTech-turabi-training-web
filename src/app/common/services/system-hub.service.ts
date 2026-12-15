import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import type { HubConnection } from '@microsoft/signalr';
import { Subject, filter, firstValueFrom, map } from 'rxjs';
import type { Notification, NotificationReadState } from '../../modules/notifications/services/notification-state.service';
import { AuthSessionService } from './auth-session.service';
import { HttpClientService } from './http-client.service';
import { SessionRefreshService } from './session-refresh.service';

interface HubEvents {
  OrderCreated: { id: number; statusId: number; isRead: boolean };
  OrderUpdated: { id: number; statusId: number; status: string; isRead: boolean };
  NotificationCreated: Notification;
  NotificationRead: NotificationReadState;
}

type HubEvent = { [Name in keyof HubEvents]: { name: Name; payload: HubEvents[Name] } }[keyof HubEvents];

@Injectable({ providedIn: 'root' })
export class SystemHubService {
  private readonly session = inject(AuthSessionService);
  private readonly api = inject(HttpClientService);
  private readonly refresh = inject(SessionRefreshService);
  private readonly status = signal<'connecting' | 'connected' | 'offline'>('offline');
  private readonly events = new Subject<HubEvent>();
  private readonly reconnects = new Subject<void>();
  private connection?: HubConnection;
  private transition = Promise.resolve();
  private retry?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  readonly connectionState = this.status.asReadonly();
  readonly reconnected = this.reconnects.asObservable();

  constructor() {
    const authChanges = this.session.sessionChanges.subscribe(() => this.syncConnection());
    inject(DestroyRef).onDestroy(() => {
      authChanges.unsubscribe();
      this.destroyed = true;
      this.syncConnection();
      this.events.complete();
      this.reconnects.complete();
    });
    this.syncConnection();
  }

  on<Name extends keyof HubEvents>(name: Name) {
    return this.events.pipe(
      filter(event => event.name === name),
      map(event => event.payload as HubEvents[Name]),
    );
  }

  private syncConnection(): void {
    clearTimeout(this.retry);
    this.status.set('offline');
    const version = this.session.sessionVersion;
    this.transition = this.transition.then(async () => {
      if (this.connection) {
        await this.connection.stop();
        this.connection = undefined;
      }
      if (!this.destroyed && version === this.session.sessionVersion && this.session.getAccessToken()) {
        await this.connect(version);
      }
    }).catch(() => this.status.set('offline'));
  }

  private async connect(version: number): Promise<void> {
    const { HubConnectionBuilder, LogLevel } = await import('@microsoft/signalr');
    if (this.destroyed || version !== this.session.sessionVersion) return;

    const isCurrent = () => !this.destroyed && this.connection === hub && version === this.session.sessionVersion;
    const hub = new HubConnectionBuilder()
      .withUrl(new URL('/hubs/system', this.api.baseUrl).href, {
        accessTokenFactory: async () => {
          const token = this.session.getAccessToken();
          if (isCurrent() && token && this.isExpired(token)) {
            await firstValueFrom(this.refresh.refresh(token));
          }

          const current = this.session.getAccessToken();
          if (!isCurrent() || !current) throw new Error('Authentication has ended.');
          return current;
        },
      })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.None)
      .build();
    this.connection = hub;

    const eventNames = [
      'OrderCreated', 'OrderUpdated', 'NotificationCreated',
      'NotificationRead',
    ] as const satisfies readonly (keyof HubEvents)[];
    for (const name of eventNames) {
      hub.on(name, (payload: HubEvents[typeof name]) => {
        if (isCurrent()) this.events.next({ name, payload } as HubEvent);
      });
    }
    hub.on('AccountDeactivated', () => {
      if (isCurrent()) this.session.endSession();
    });

    let needsCatchUp = false;
    const ready = () => {
      if (!isCurrent()) return;
      this.status.set('connected');
      if (needsCatchUp) this.reconnects.next();
      needsCatchUp = true;
    };
    const start = () => {
      if (!isCurrent()) return;
      this.status.set('connecting');
      void hub.start().then(ready, retryStart);
    };
    const retryStart = () => {
      if (!isCurrent()) return;
      needsCatchUp = true;
      this.status.set('offline');
      clearTimeout(this.retry);
      this.retry = setTimeout(start, 5000);
    };
    hub.onreconnecting(() => { if (isCurrent()) this.status.set('connecting'); });
    hub.onreconnected(ready);
    hub.onclose(retryStart);

    start();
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
