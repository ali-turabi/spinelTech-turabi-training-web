import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, finalize, switchMap } from 'rxjs';
import { AuthSessionService } from '../../../common/services/auth-session.service';
import { HttpClientService } from '../../../common/services/http-client.service';
import { ToastService } from '../../../common/components/toast/toast.service';

interface Session {
  id: string;
  loginAt: string;
  lastActivityAt: string;
  expiresAt: string;
  isCurrent: boolean;
  userAgent: string | null;
}

@Component({
  standalone: true,
  imports: [DatePipe],
  templateUrl: './sessions.component.html',
  styleUrl: './sessions.component.css',
})
export class SessionsComponent {
  private readonly api = inject(HttpClientService);
  private readonly auth = inject(AuthSessionService);
  private readonly toast = inject(ToastService);
  private readonly lifetime = inject(DestroyRef);

  readonly sessions = signal<Session[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly confirmation = signal<{ path: string; endsCurrent: boolean } | null>(null);

  constructor() {
    this.refresh();
  }

  refresh(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.get('account/sessions').pipe(
      takeUntilDestroyed(this.lifetime),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: sessions => this.sessions.set(sessions),
      error: () => this.error.set('Could not load your sessions.'),
    });
  }

  confirm(path: string, endsCurrent = false): void {
    if (!this.busy()) this.confirmation.set({ path, endsCurrent });
  }

  revoke(): void {
    const action = this.confirmation();
    if (!action || this.busy()) return;
    this.confirmation.set(null);
    this.busy.set(true);
    this.error.set('');
    this.api.post('account/sessions/' + action.path, null).pipe(
      switchMap(() => {
        if (action.endsCurrent) {
          this.auth.endSession();
          return EMPTY;
        }
        return this.api.get('account/sessions');
      }),
      takeUntilDestroyed(this.lifetime),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: sessions => {
        this.sessions.set(sessions);
        this.toast.success('Session Management', 'The selected sessions were signed out.');
      },
      error: () => this.toast.error('Session Management', 'Could not complete the request. Refresh to check your sessions.'),
    });
  }

  device(agent: string | null): string {
    if (!agent) return 'Unknown device';
    if (/iPad|Tablet/i.test(agent) || (/Android/i.test(agent) && !/Mobile/i.test(agent))) return 'Tablet';
    return /Mobile|iPhone/i.test(agent) ? 'Phone' : 'Computer';
  }

  os(agent: string | null): string {
    return agent?.match(/Windows|Android|iPhone|iPad|Mac OS X|Linux/i)?.[0] ?? 'Unknown OS';
  }

  browser(agent: string | null): string {
    if (!agent) return 'Unknown browser';
    if (/Edg(?:e|A|iOS)?\//.test(agent)) return 'Edge';
    if (/OPR\//.test(agent)) return 'Opera';
    if (/Chrome\/|CriOS\//.test(agent)) return 'Chrome';
    if (/Firefox\/|FxiOS\//.test(agent)) return 'Firefox';
    return /Safari\//.test(agent) ? 'Safari' : 'Unknown browser';
  }
}
