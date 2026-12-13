import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, Directive, ElementRef, inject, NgZone } from '@angular/core';

@Directive({ selector: '[appShowcaseReveal]', standalone: true })
export class ShowcaseRevealDirective {
  constructor() {
    const document = inject(DOCUMENT);
    const root = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const zone = inject(NgZone);
    const lifetime = inject(DestroyRef);
    let dispose: (() => void) | undefined;
    lifetime.onDestroy(() => dispose?.());

    afterNextRender(() => zone.runOutsideAngular(() => {
      const view = document.defaultView;
      if (!view || view.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      void import('gsap').then(({ gsap }) => {
        if (!root.isConnected) return;
        const media = gsap.matchMedia();
        dispose = () => media.revert();
        media.add('(prefers-reduced-motion: no-preference)', () => {
          const visual = root.querySelector('[data-showcase-image]');
          const lines = root.querySelectorAll('[data-showcase-line]');
          const timeline = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: 'transform,opacity' } });
          if (visual) timeline.fromTo(visual, { scale: 1.2, xPercent: 8 },
            { scale: 1, xPercent: 0, duration: 1.06 }, 0);
          if (lines.length) timeline.from(lines, { yPercent: 85, opacity: 0, stagger: 0.13, duration: 0.72 }, 0.1);
        });
      }).catch(() => {});
    }));
  }
}


