import { ToastContainerComponent } from './common/components/toast-container/toast-container.component';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SystemHubService } from './common/services/system-hub.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  imports: [RouterOutlet, ToastContainerComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'turabi-ecommerce-web';

  constructor() {
    inject(SystemHubService);
  }
}

