import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { NotificationStateService, type Notification } from './services/notification-state.service';

@Directive({ selector: '[appReadWhenVisible]', standalone: true })
export class ReadWhenVisibleDirective {
  readonly appReadWhenVisible = input.required<Notification>();

  constructor() {
    const state = inject(NotificationStateService);
    const document = inject(DOCUMENT);
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      let inView = false;
      const acknowledge = () => {
        if (inView && document.visibilityState === 'visible' && !element.closest('details:not([open])')) {
          state.markRead(this.appReadWhenVisible());
        }
      };
      const observer = new IntersectionObserver(entries => {
        const entry = entries[entries.length - 1];
        inView = entry.isIntersecting && entry.intersectionRatio >= 0.5;
        acknowledge();
      }, { threshold: 0.5 });

      observer.observe(element);
      document.addEventListener('visibilitychange', acknowledge);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        document.removeEventListener('visibilitychange', acknowledge);
      });
    });
  }
}
