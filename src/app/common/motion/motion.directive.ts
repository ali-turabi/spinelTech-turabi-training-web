import { DOCUMENT } from '@angular/common';
import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input, NgZone } from '@angular/core';
import { motion, type MotionPreset } from './motion-presets';

@Directive({ selector: '[appMotion]', standalone: true })
export class MotionDirective {
  readonly appMotion = input.required<MotionPreset>();
  readonly motionIndex = input(0);

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly lifetime = inject(DestroyRef);

  private destroyed = false;

  constructor() {
    this.lifetime.onDestroy(() => this.destroyed = true);
    afterNextRender(() => this.zone.runOutsideAngular(() => void this.play()));
  }

  private async play(): Promise<void> {
    const preference = this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
    if (!preference || preference.matches) return;

    const preset = this.appMotion();
    const scroll = preset === 'card';
    const art = preset === 'hero' ? this.element.querySelector('[data-motion-parallax]') : null;
    const parallax = '(min-width: 768px) and (pointer: fine) and (prefers-reduced-motion: no-preference)';
    const desktop = art && this.document.defaultView!.matchMedia(parallax).matches;
    try {
      const [{ gsap }, plugin] = await Promise.all([
        import('gsap'),
        scroll || desktop ? import('gsap/ScrollTrigger') : Promise.resolve(null),
      ]);
      if (this.destroyed || preference.matches || !this.element.isConnected) return;

      if (plugin) gsap.registerPlugin(plugin.ScrollTrigger);
      const media = gsap.matchMedia();
      this.lifetime.onDestroy(() => media.revert());
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const element = this.element;
        const position = Math.min(this.motionIndex() % 8, 7) * motion.stagger;
        const timeline = gsap.timeline({
          defaults: { ease: motion.ease, clearProps: 'transform,opacity,clipPath' },
          scrollTrigger: scroll ? { trigger: element, start: 'top bottom-=24', once: true } : undefined,
          delay: preset === 'hero' ? 0 : position,
        });

        if (preset === 'hero') {
          const targets = element.querySelectorAll<HTMLElement>('[data-motion-stage]:not(img)');
          const image = element.querySelector('img[data-motion-stage]');
          timeline.from(targets.length ? targets : element, {
            y: 36, opacity: 0.48, duration: 1.06, stagger: 0.13,
          });
          if (image) {
            timeline.from(image, {
              scale: 1.05, opacity: 0.65, clipPath: 'inset(10% 12% round 12px)',
              duration: motion.duration.hero,
            }, 0.1);
          }
        } else if (preset === 'card') {
          const picture = element.querySelector('.catalog-image app-image-thumbnail');
          timeline.from(element, { y: 30, opacity: 0.72, duration: 0.65, immediateRender: false });
          if (picture) timeline.fromTo(picture,
            { clipPath: 'inset(14% 9% 14% 9% round 12%)', scale: 1.11 },
            { clipPath: 'inset(0% round 0%)', scale: 1, duration: 0.75, immediateRender: false }, 0);
        } else if (preset === 'feedback') {
          timeline.from(element, { scale: 0.94, opacity: 0.66, duration: motion.duration.feedback });
        } else {
          timeline.from(element, { y: preset === 'row' ? 5 : 13, opacity: 0.68, duration: motion.duration.enter });
        }
      });

      if (plugin && art && desktop) {
        media.add(parallax, () => {
          gsap.to(art, {
            yPercent: 22,
            ease: 'none',
            scrollTrigger: { trigger: this.element, start: 'top top', end: 'bottom top', scrub: true },
          });
        });
      }
    } catch {
      // The page remains usable if the optional animation bundle cannot load.
    }
  }
}




