import { ToastContainerComponent } from './common/components/toast/toast-container.component';
import { PointerMotionDirective } from './common/motion/pointer-motion.directive';
import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastContainerComponent],
  hostDirectives: [PointerMotionDirective],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'turabi-ecommerce-web';
}

