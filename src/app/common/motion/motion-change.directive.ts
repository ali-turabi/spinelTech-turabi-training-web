import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, effect, ElementRef, inject, input, NgZone } from '@angular/core';
import { motion } from './motion-presets';

@Directive({ selector: '[appMotionChange]', standalone: true })
export class MotionChangeDirective {
  readonly appMotionChange = input.required<string | number | boolean | null>();
  readonly motionChangeStyle = input<'pulse' | 'ring'>('pulse');

  private readonly document = inject(DOCUMENT);
  private readonly element = inject<ElementRef<HTMLElement | SVGElement>>(ElementRef).nativeElement;
  private readonly zone = inject(NgZone);
  private previous: string | number | boolean | null | undefined;
  private animation?: Animation;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.animation?.cancel());
    effect(() => {
      const value = this.appMotionChange();
      const previous = this.previous;
      this.previous = value;
      const style = this.motionChangeStyle();
      if (previous === undefined || previous === value || value === null) return;
      if (this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      this.zone.runOutsideAngular(() => {
        this.animation?.cancel();
        const frames = style === 'ring'
          ? [{ rotate: '0deg' }, { rotate: '-14deg' }, { rotate: '12deg' }, { rotate: '-6deg' }, { rotate: '0deg' }]
          : [{ scale: '1' }, { scale: '1.09' }, { scale: '1' }];
        this.animation = this.element.animate?.(frames, {
          duration: motion.duration.feedback * 1000,
          easing: 'ease-out',
        });
      });
    });
  }
}
