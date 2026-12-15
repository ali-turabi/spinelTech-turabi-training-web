import { ToastContainerComponent } from './common/components/toast-container/toast-container.component';
import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SystemHubService } from './common/services/system-hub.service';

@Component({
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

