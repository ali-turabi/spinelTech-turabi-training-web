import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { ProfileStore } from './common/services/profile-store.service';
import { ToastContainerComponent } from './common/components/toast-container/toast-container.component';
import { HeaderComponent } from './modules/dashboard/dashboard-header/dashboard-header.component';
import { SidebarComponent } from './modules/dashboard/dashboard-nav/dashboard-nav.component';
import { FooterComponent } from './modules/dashboard/footer/footer.component';

@Component({
  selector: 'app-root',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HeaderComponent, SidebarComponent, FooterComponent, ToastContainerComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly profiles = inject(ProfileStore);
  readonly showLayout = signal(false);
  readonly menuOpen = signal(false);

  // Feature styles still distinguish admin records from the storefront.
  get role(): string {
    return this.profiles.profile()?.role ?? '';
  }

  constructor() {
    this.updateLayout();
    this.router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (event instanceof NavigationEnd) this.updateLayout();
    });
  }

  private updateLayout(): void {
    let page = this.router.routerState.snapshot.root;
    while (page.firstChild) page = page.firstChild;
    this.showLayout.set(page.data['authenticatedLayout'] === true);
    this.menuOpen.set(false);
  }
}
