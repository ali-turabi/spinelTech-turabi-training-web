import { ProfileStore } from '../../../common/services/profile-store.service';
import { AuthSessionService } from '../../../common/services/auth-session.service';
import { ToastService } from '../../../common/components/toast/toast.service';
import { HttpParams } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, takeUntil, finalize, forkJoin, type Observable, type Subscription } from 'rxjs';
import { SystemHubService } from '../../../common/services/system-hub.service';
import { HttpClientService } from '../../../common/services/http-client.service';

export interface Notification {
  id: number;
  title: string;
  message: string;
  notificationType: string;
  category: string;
  severity: string;
  relatedEntityId: number | null;
  relatedEntityType: string | null;
  createdAt: string;
  updatedAt: string | null;
  isResolved: boolean;
  resolvedAt: string | null;
  stockQuantity: number | null;
  lowStockThreshold: number | null;
  isRead?: boolean | null;
}

export interface NotificationPage {
  items: Notification[];
  totalCount: number;
  pageNumber: number;
  totalPages: number;
}

export interface NotificationFilters {
  search: string;
  category: string;
  type: string;
  isRead: boolean | null;
  isResolved: boolean | null;
  oldestFirst: boolean;
}

export interface NotificationReadState {
  unreadCount: number;
}

@Injectable({ providedIn: 'root' })
export class NotificationStateService {
  private readonly toast = inject(ToastService);
  private readonly api = inject(HttpClientService);
  private readonly hubs = inject(SystemHubService);
  private readonly lifecycle = inject(DestroyRef);
  private readonly changes = new Subject<'created' | 'read' | 'sync'>();
  private readonly records = signal(new Map<number, Notification>());
  private readonly recentIds = signal<number[]>([]);
  private started = false;
  private readonly sessionEnded = new Subject<void>();
  private eventRevision = 0;
  private refreshRequest?: Subscription;
  private loaded = false;
  private readWhenLoaded = false;
  private allReadsPending = false;
  private readonly seenEvents = new Set<number>();

  readonly changed = this.changes.asObservable();
  private readonly arrivals = new Subject<number>();
  readonly arrived = this.arrivals.asObservable();
  readonly customer = computed(() => this.profile()?.role === 'Customer');
  private readonly profile = inject(ProfileStore).profile;
  readonly unreadCount = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly readError = signal('');
  readonly connectionState = this.hubs.connectionState;
  readonly recent = computed(() => this.recentIds().flatMap(id => {
    const item = this.records().get(id);
    return item ? [item] : [];
  }));

  constructor() {
    inject(AuthSessionService).sessionChanges.pipe(takeUntilDestroyed()).subscribe(() => this.reset());
    this.lifecycle.onDestroy(() => {
      this.changes.complete();
      this.arrivals.complete();
    });
  }

  private reset(): void {
    this.sessionEnded.next();
    this.started = false;
    this.records.set(new Map());
    this.recentIds.set([]);
    this.seenEvents.clear();
    this.loaded = false;
    this.readWhenLoaded = false;
    this.loading.set(false);
    this.error.set('');
    this.readError.set('');
    this.unreadCount.set(0);
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.hubs.notificationCreated.pipe(takeUntil(this.sessionEnded), takeUntilDestroyed(this.lifecycle))
      .subscribe(item => this.receive(item));
    this.hubs.notificationRead.pipe(takeUntil(this.sessionEnded), takeUntilDestroyed(this.lifecycle))
      .subscribe(state => this.applyRead(state));
    this.hubs.reconnected.pipe(takeUntil(this.sessionEnded), takeUntilDestroyed(this.lifecycle)).subscribe(() => this.refresh(true));
    if (!this.loading()) this.refresh();
  }

  list(page: number, filters: NotificationFilters, pageSize = 10): Observable<NotificationPage> {
    let params = new HttpParams().set('pageNumber', page).set('pageSize', pageSize);
    for (const [key, value] of Object.entries(filters)) {
      if (value !== null && value !== '') params = params.set(key, String(value));
    }
    return this.api.get<NotificationPage>('notifications', params);
  }

  isRead(item: Notification): boolean {
    return item.isRead === true;
  }

  item(id: number): Notification | undefined {
    return this.records().get(id);
  }

  refresh(reconnected = false): void {
    this.refreshRequest?.unsubscribe();
    const revision = this.eventRevision;
    this.loading.set(!this.loaded);
    this.error.set('');
    this.refreshRequest = forkJoin({
      recent: this.api.get<NotificationPage>('notifications/recent'),
      unread: this.api.get<{ data: number }>('notifications/unread-count'),
    }).pipe(takeUntil(this.sessionEnded), takeUntilDestroyed(this.lifecycle)).subscribe({
      next: ({ recent, unread }) => {
        this.loading.set(false);
        this.loaded = true;
        if (revision !== this.eventRevision) {
          // The live stream changed while the snapshot was being loaded.
          this.refresh(reconnected);
          return;
        }

        this.merge(recent.items, true);
        this.recentIds.set(recent.items.map(item => item.id));
        this.unreadCount.set(unread.data);
        if (this.readWhenLoaded) {
          this.readWhenLoaded = false;
          this.markAllRead();
        }
        if (reconnected) this.changes.next('sync');
      },
      error: () => {
        this.loading.set(false);
        this.readWhenLoaded = false;
        this.error.set('Notifications could not be loaded.');
      },
    });
  }

  onDropdownToggle(open: boolean): void {
    this.readWhenLoaded = open && !this.loaded;
    if (open && this.loaded) this.markAllRead();
  }

  private markAllRead(): void {
    if (this.unreadCount() === 0 || this.allReadsPending) return;

    this.readError.set('');
    this.allReadsPending = true;
    this.api.post<{ success: boolean; data: NotificationReadState | null }>('notifications/read-all', null).pipe(
      takeUntil(this.sessionEnded),
      takeUntilDestroyed(this.lifecycle),
      finalize(() => { this.allReadsPending = false; }),
    ).subscribe({
      next: result => {
        if (result?.success === true && result.data) this.applyRead(result.data);
        else this.readError.set('Could not mark notifications as seen. Reopen the list to try again.');
      },
      error: () => {
        this.readError.set('Could not mark notifications as seen. Reopen the list to try again.');
      },
    });
  }

  private receive(item: Notification): void {
    this.eventRevision++;
    const alreadyDelivered = this.seenEvents.has(item.id);
    const known = this.recentIds().includes(item.id) || alreadyDelivered;
    this.merge([item]);
    this.recentIds.update(ids => [...new Set([item.id, ...ids])].sort((a, b) => b - a).slice(0, 10));

    if (!known && !this.isRead(item)) {
      this.unreadCount.update(count => count + 1);
      if (this.loaded && this.connectionState() === 'connected') this.toast.info(item.message, item.title);
    }

    this.seenEvents.add(item.id);
    if (this.seenEvents.size > 256) {
      const oldest = this.seenEvents.values().next();
      if (!oldest.done) this.seenEvents.delete(oldest.value);
    }

    if (!known) {
      this.arrivals.next(item.id);
    }
    const stockRestored = !alreadyDelivered && item.notificationType === 'StockRestored';
    if (stockRestored) this.refresh();
    if (!known || stockRestored) {
      this.changes.next('created');
    }
  }

  private applyRead(state: NotificationReadState): void {
    this.eventRevision++;
    this.records.update(current => new Map([...current].map(([id, item]) =>
      [id, { ...item, isRead: true }])));
    this.unreadCount.set(state.unreadCount);
    this.changes.next('read');
  }

  private merge(items: Notification[], authoritative = false): void {
    this.records.update(current => {
      const next = new Map(current);
      for (const item of items) {
        const previous = current.get(item.id);
        const incomingVersion = item.updatedAt ?? item.createdAt;
        const previousVersion = previous?.updatedAt ?? previous?.createdAt ?? '';
        if (incomingVersion >= previousVersion) {
          next.set(item.id, { ...item, isRead: this.isRead(item) || (!authoritative && previous?.isRead === true) });
        }
      }
      // Preserve recent and recently delivered notifications without growing indefinitely.
      for (const id of [...next.keys()].sort((a, b) => b - a).slice(256)) next.delete(id);
      return next;
    });
  }

}

