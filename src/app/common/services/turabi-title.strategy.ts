import { Injectable, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class TurabiTitleStrategy extends TitleStrategy {
  private readonly documentTitle = inject(Title);
  readonly pageTitle = signal('Dashboard');
  private baseTitle = 'Turabi Ecommerce';
  private unreadOrders = 0;

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const pageTitle = this.buildTitle(snapshot);
    this.pageTitle.set(pageTitle ?? 'Dashboard');
    this.baseTitle = pageTitle ? `${pageTitle} | Turabi Ecommerce` : 'Turabi Ecommerce';
    this.renderTitle();
  }

  setUnreadOrders(count: number): void {
    this.unreadOrders = count;
    this.renderTitle();
  }

  private renderTitle(): void {
    const count = this.unreadOrders > 99 ? '99+' : this.unreadOrders;
    this.documentTitle.setTitle(count ? `(${count}) ${this.baseTitle}` : this.baseTitle);
  }
}
