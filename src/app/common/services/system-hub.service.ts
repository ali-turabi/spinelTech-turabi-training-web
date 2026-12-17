import { Injectable, inject, signal, type OnDestroy } from '@angular/core';
import type { HubConnection } from '@microsoft/signalr';
import { Subject, firstValueFrom } from 'rxjs';
import type { Notification, NotificationReadState } from '../../modules/notifications/services/notification-state.service';
import { AuthSessionService, readSessionClaims } from './auth-session.service';
import { HttpClientService } from './http-client.service';
import { SessionRefreshService } from './session-refresh.service';

interface CreatedOrder {
  id: number;
  statusId: number;
  isRead: boolean;
}

interface UpdatedOrder extends CreatedOrder {
  status: string;
}

@Injectable({ providedIn: 'root' })
export class SystemHubService implements OnDestroy {
  private readonly session = inject(AuthSessionService);
  private readonly api = inject(HttpClientService);
  private readonly refresh = inject(SessionRefreshService);
  private readonly status = signal<'connecting' | 'connected' | 'offline'>('offline');
  private readonly createdOrders = new Subject<CreatedOrder>();
  private readonly updatedOrders = new Subject<UpdatedOrder>();
  private readonly createdNotifications = new Subject<Notification>();
  private readonly readNotifications = new Subject<NotificationReadState>();
  private readonly reconnects = new Subject<void>();
  private connection?: HubConnection;
  private transition = Promise.resolve();
  private retry?: ReturnType<typeof setTimeout>;
  private destroyed = false;

  readonly connectionState = this.status.asReadonly();
  readonly reconnected = this.reconnects.asObservable();

  readonly orderCreated = this.createdOrders.asObservable();
  readonly orderUpdated = this.updatedOrders.asObservable();
  readonly notificationCreated = this.createdNotifications.asObservable();
  readonly notificationRead = this.readNotifications.asObservable();
  private readonly authChanges = this.session.sessionChanges.subscribe(() => this.syncConnection());

  constructor() {
    this.syncConnection();
  }

  ngOnDestroy(): void {
    this.authChanges.unsubscribe();
    this.destroyed = true;
    this.syncConnection();
    this.createdOrders.complete();
    this.updatedOrders.complete();
    this.createdNotifications.complete();
    this.readNotifications.complete();
    this.reconnects.complete();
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
          const expires = token ? readSessionClaims(token)?.exp : undefined;
          if (isCurrent() && token && typeof expires === 'number' && expires * 1000 <= Date.now()) {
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

    hub.on('OrderCreated', (order: CreatedOrder) => {
      if (isCurrent()) this.createdOrders.next(order);
    });
    hub.on('OrderUpdated', (order: UpdatedOrder) => {
      if (isCurrent()) this.updatedOrders.next(order);
    });
    hub.on('NotificationCreated', (notification: Notification) => {
      if (isCurrent()) this.createdNotifications.next(notification);
    });
    hub.on('NotificationRead', (state: NotificationReadState) => {
      if (isCurrent()) this.readNotifications.next(state);
    });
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
}
