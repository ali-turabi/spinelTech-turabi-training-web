import { Directive } from '@angular/core';

@Directive({
  selector: '[appAnimatedHeading]',
  standalone: true,
  host: { class: 'turabi-animated-heading' },
})
export class AnimatedHeadingDirective {}
