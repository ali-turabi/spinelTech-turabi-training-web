import { AnimatedBorderDirective } from '../../common/motion/animated-border.directive';
import { MotionDirective } from '../../common/motion/motion.directive';
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [AnimatedBorderDirective, MotionDirective, RouterLink],
  templateUrl: './not-found.component.html',
  styleUrl: './not-found.component.css',
})
export class NotFoundComponent {}