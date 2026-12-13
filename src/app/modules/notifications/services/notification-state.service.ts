import { ToastService } from '../../../common/components/toast/toast.service';
import { AuthSessionService } from '../../../common/services/auth-session.service';
import { HttpParams } from '@angular/common/http';
import { DestroyRef, Injectable, computed, inject, signal, type Signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, EMPTY, catchError, concatMap, finalize, forkJoin, tap, type Observable } from 'rxjs';
import { AdminHubService } from '../../../common/services/admin-hub.service';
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

interface ReadState { id: number; unreadCount: number; }
type SyncStatus = 'connecting' | 'connected' | 'offline';

@Injectable()
export class NotificationStateService {
  private readonly toast = inject(ToastService);
  private readonly session = inject(AuthSessionService);
  private readonly api = inject(HttpClientService);
  private readonly hubs = inject(AdminHubService);
  private readonly lifecycle = inject(DestroyRef);
  private readonly changes = new Subject<'created' | 'updated' | 'read' | 'sync'>();
  private readonly seenRequests = new Subject<number>();
  private readonly pendingReads = new Set<number>();
  private readonly records = signal(new Map<number, Notification>());
  private readonly readIds = signal(new Set<number>());
  private readonly recentIds = signal<number[]>([]);
  private readonly connection = signal<Signal<SyncStatus> | undefined>(undefined);
  private started = false;
  private eventRevision = 0;
  private snapshot = 0;
  private loaded = false;
  private receiptSync?: ReturnType<typeof setTimeout>;
  private readonly seenEvents = new Set<number>();

  readonly changed = this.changes.asObservable();
  private readonly arrivals = new Subject<number>();
  readonly arrived = this.arrivals.asObservable();
  readonly customer = signal(false);
  readonly unreadCount = signal(0);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly readError = signal('');
  readonly toastSequence = signal(0);
  readonly connectionState = computed(() => this.connection()?.() ?? 'offline');
  readonly recent = computed(() => this.recentIds().flatMap(id => {
    const item = this.records().get(id);
    return item ? [item] : [];
  }));

  constructor() {
    this.seenRequests.pipe(
      concatMap(id => this.api.post(`notifications/${id}/read`, null).pipe(
        tap(result => {
          if (result?.data) this.applyRead(result.data);
        }),
        catchError(() => {
          this.readError.set('Could not mark notifications as seen. Reopen the list to try again.');
          return EMPTY;
        }),
        finalize(() => this.pendingReads.delete(id)),
      )),
      takeUntilDestroyed(this.lifecycle),
    ).subscribe();

    this.lifecycle.onDestroy(() => {
      clearTimeout(this.receiptSync);
      this.changes.complete();
      this.arrivals.complete();
    });
  }

  start(customer = false): void {
    if (this.started) return;
    this.started = true;
    this.customer.set(customer);
    this.connection.set(this.hubs.connect('/hubs/notifications', (hub, isCurrent) => {
      hub.on('SessionRevoked', () => {
        if (!isCurrent()) return;
        this.session.endSession();
        this.toast.warning('Session ended', 'This session was signed out.');
      });
      hub.on('AccountDeactivated', () => {
        if (!customer || !isCurrent()) return;
        this.session.endSession();
      });
      for (const event of ['NotificationCreated', 'NotificationUpdated', 'NotificationResolved']) {
        hub.on(event, (item: Notification) => {
          if (!isCurrent()) return;
          this.receive(item, event === 'NotificationCreated');
        });
      }
      hub.on('NotificationRead', (state: ReadState) => {
        if (isCurrent()) this.applyRead(state);
      });
    }, reconnected => {
      if (reconnected) this.refresh(true);
    }));
    if (!this.loading()) this.refresh();
  }

  list(page: number, filters: NotificationFilters, pageSize = 10): Observable<NotificationPage> {
    let params = new HttpParams().set('pageNumber', page).set('pageSize', pageSize);
    for (const [key, value] of Object.entries(filters)) {
      if (value !== null && value !== '') params = params.set(key, String(value));
    }
    return this.api.get('notifications', params);
  }

  isRead(item: Notification): boolean {
    return item.isRead === true || this.readIds().has(item.id);
  }

  item(id: number): Notification | undefined {
    return this.records().get(id);
  }

  refresh(reconnected = false): void {
    const request = ++this.snapshot;
    const revision = this.eventRevision;
    this.loading.set(!this.loaded);
    this.error.set('');
    forkJoin({
      recent: this.api.get('notifications/recent'),
      unread: this.api.get('notifications/unread-count'),
    }).pipe(takeUntilDestroyed(this.lifecycle)).subscribe({
      next: ({ recent, unread }) => {
        if (request !== this.snapshot) return;
        this.loading.set(false);
        this.loaded = true;
        if (revision !== this.eventRevision) {
          // The live stream changed while the snapshot was being loaded.
          this.refresh(reconnected);
          return;
        }

        this.merge(recent.items, true);
        this.recentIds.set(recent.items.map((item: Notification) => item.id));
        this.unreadCount.set(unread.data);
        if (reconnected) this.changes.next('sync');
      },
      error: () => {
        if (request !== this.snapshot) return;
        this.loading.set(false);
        this.error.set('Notifications could not be loaded.');
      },
    });
  }

  markRead(item: Notification): void {
    if (this.isRead(item) || this.pendingReads.has(item.id)) return;

    this.readError.set('');
    this.pendingReads.add(item.id);
    this.seenRequests.next(item.id);
  }


  private receive(item: Notification, created: boolean): void {
    this.eventRevision++;
    const known = this.recentIds().includes(item.id) || this.seenEvents.has(item.id);
    this.merge([item]);
    if (created) {
      this.recentIds.update(ids => [...new Set([item.id, ...ids])].sort((a, b) => b - a).slice(0, 10));
      if (!known && !this.isRead(item)) {
        this.unreadCount.update(count => count + 1);
        if (this.loaded && this.connectionState() === 'connected') this.showToast(item);
      }
      this.seenEvents.add(item.id);
      if (this.seenEvents.size > 256) {
        const oldest = this.seenEvents.values().next();
        if (!oldest.done) this.seenEvents.delete(oldest.value);
      }
    }
    if (created && !known) this.arrivals.next(item.id);
    this.changes.next(created && !known ? 'created' : 'updated');
  }

  private applyRead(state: ReadState): void {
    this.eventRevision++;
    this.unreadCount.set(state.unreadCount);
    this.readIds.update(ids => {
      const updated = new Set(ids).add(state.id);
      if (updated.size > 256) {
        const oldest = updated.values().next();
        if (!oldest.done) updated.delete(oldest.value);
      }
      return updated;
    });
    this.records.update(current => new Map([...current].map(([id, item]) =>
      [id, id === state.id ? { ...item, isRead: true } : item])));
    this.changes.next('read');
    // Fetch the authoritative count if a creation raced the receipt.
    clearTimeout(this.receiptSync);
    this.receiptSync = setTimeout(() => this.refresh(), 250);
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

  private showToast(item: Notification): void {
    this.toastSequence.update(sequence => sequence + 1);
    this.toast.info(item.title, item.message);
  }
}

