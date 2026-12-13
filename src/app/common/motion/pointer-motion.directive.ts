import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, Directive, ElementRef, inject, NgZone } from '@angular/core';

@Directive({ selector: '[appPointerMotion]', standalone: true })
export class PointerMotionDirective {
  constructor() {
    const root = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const window = inject(DOCUMENT).defaultView;
    const zone = inject(NgZone);
    const lifetime = inject(DestroyRef);

    afterNextRender(() => zone.runOutsideAngular(() => {
      if (!window) return;
      const motion = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
      const input = new AbortController();
      let target: HTMLElement | null = null;
      let frame = 0;
      let x = 0;
      let y = 0;

      const clear = () => {
        if (frame) window.cancelAnimationFrame(frame);
        frame = 0;
        if (!target) return;
        target.removeAttribute('data-pointer-active');
        for (const property of ['--pointer-x', '--pointer-y', '--tilt-x', '--tilt-y']) {
          target.style.removeProperty(property);
        }
        target = null;
      };

      root.addEventListener('pointermove', event => {
        if (!motion.matches || event.pointerType !== 'mouse') return;
        const node = (event.target as Element).closest<HTMLElement>('[data-pointer-motion]');
        if (node !== target) {
          clear();
          target = node;
        }
        if (!target) return;
        x = event.clientX;
        y = event.clientY;
        if (frame) return;
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          if (!target?.isConnected) return;
          const bounds = target.getBoundingClientRect();
          if (!bounds.width || !bounds.height) return;
          const localX = Math.min(1, Math.max(0, (x - bounds.left) / bounds.width));
          const localY = Math.min(1, Math.max(0, (y - bounds.top) / bounds.height));
          target.style.setProperty('--pointer-x', `${localX * 100}%`);
          target.style.setProperty('--pointer-y', `${localY * 100}%`);
          target.style.setProperty('--tilt-x', `${(0.5 - localY) * 13}deg`);
          target.style.setProperty('--tilt-y', `${(localX - 0.5) * 13}deg`);
          target.setAttribute('data-pointer-active', '');
        });
      }, { passive: true, signal: input.signal });

      root.addEventListener('pointerleave', clear, { signal: input.signal });
      motion.addEventListener('change', clear, { signal: input.signal });
      lifetime.onDestroy(() => {
        input.abort();
        clear();
      });
    }));
  }
}
