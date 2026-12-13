import { Directive, input } from '@angular/core';

@Directive({
  selector: '[appAnimatedBorder]',
  standalone: true,
  host: {
    '[attr.data-animated-border]': 'appAnimatedBorder() || "continuous"',
  },
})
export class AnimatedBorderDirective {
  readonly appAnimatedBorder = input<'' | 'continuous' | 'hover'>('continuous');
}
