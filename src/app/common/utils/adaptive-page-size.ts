import { afterNextRender, DestroyRef, ElementRef, inject, NgZone } from '@angular/core';

interface PageFit {
  row: number;
  mobileRow?: number;
  columns?: boolean;
}

export function adaptivePageSize(options: PageFit, onChange: (size: number) => void) {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const lifetime = inject(DestroyRef);
  const zone = inject(NgZone);
  let destroyed = false;

  const viewport = host.ownerDocument.defaultView;
  let applied = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const measure = () => {
    const width = host.clientWidth || viewport?.innerWidth || 1024;
    const height = viewport?.innerHeight || 800;
    const region = host.querySelector('.stable-table-region, .stable-notifications, .stable-order-history, .stable-catalog');
    const footer = host.querySelector('.stable-footer');
    const top = region ? region.getBoundingClientRect().top + (viewport?.scrollY ?? 0) : 245;
    const available = Math.max(180, height - top - Math.max(54, footer?.clientHeight ?? 0) - (options.columns ? 30 : 75));
    const recordBody = host.querySelector<HTMLElement>('.record-body');
    const compact = width <= 992;
    const rowHeight = compact ? options.mobileRow ?? options.row : options.row;
    const grid = options.columns ? host.querySelector('.catalog-grid') : null;
    const tracks = grid && viewport?.getComputedStyle(grid).gridTemplateColumns;
    const columns = tracks && tracks !== 'none' ? tracks.split(' ').length
      : options.columns ? Math.max(1, Math.floor((width - (compact ? 0 : 240)) / 215)) : 1;
    const capacity = recordBody?.clientHeight ? Math.max(0, recordBody.clientHeight - (recordBody.querySelector('thead')?.offsetHeight ?? 0)) : available;
    return Math.max(2, Math.min(50, Math.floor(capacity / rowHeight) * columns));
  };

  const apply = () => {
    const size = measure();
    if (size !== applied) {
      applied = size;
      zone.run(() => onChange(size));
    }
  };

  afterNextRender(() => {
    let width = viewport?.innerWidth;
    let height = viewport?.innerHeight;
    const queue = () => {
      if (width === viewport?.innerWidth && height === viewport?.innerHeight) return;
      width = viewport?.innerWidth;
      height = viewport?.innerHeight;
      clearTimeout(timer);
      timer = setTimeout(apply, 180);
    };
    viewport?.addEventListener('resize', queue);
    // Apply the measured size after the current Angular check so bound values stay stable.
    queueMicrotask(() => {
      if (!destroyed) apply();
    });
    lifetime.onDestroy(() => {
      destroyed = true;
      viewport?.removeEventListener('resize', queue);
      clearTimeout(timer);
    });
  });
}
