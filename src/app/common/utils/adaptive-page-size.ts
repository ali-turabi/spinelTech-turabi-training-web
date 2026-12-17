import { afterNextRender, DestroyRef, ElementRef, inject, NgZone } from '@angular/core';

interface PageFit {
  row: number;
  mobileRow?: number;
  panel?: string;
}

export function adaptivePageSize(options: PageFit, onChange: (size: number) => void): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const lifetime = inject(DestroyRef);
  const zone = inject(NgZone);

  afterNextRender(() => zone.runOutsideAngular(() => {
    const panel = host.querySelector(options.panel ?? '[data-paginated]');
    const body = panel?.querySelector<HTMLElement>('.record-body');
    if (!panel || !body) return;

    let pageSize = 0;
    let lastWidth = 0;
    let rowHeight = 0;
    let timer: ReturnType<typeof setTimeout>;
    let observedContent: Element | null = null;

    const measure = (): void => {
      const width = body.clientWidth;
      if (!width) return;

      const mobile = window.innerWidth < 768;
      const content = body.querySelector('table, .notification-results');
      if (content !== observedContent) {
        if (observedContent) resize.unobserve(observedContent);
        observedContent = content;
        if (content) resize.observe(content);
      }

      // Keep the tallest row seen at this width so variable-height pages cannot
      // alternate between two page sizes when each request returns different rows.
      if (width !== lastWidth) {
        lastWidth = width;
        rowHeight = 0;
      }

      const items = body.querySelectorAll('tbody > tr:not(:has([colspan])), .notification-results > article');
      for (const item of items) {
        rowHeight = Math.max(rowHeight, item.getBoundingClientRect().height);
      }

      const footer = panel.querySelector('.stable-footer');
      const header = body.querySelector('thead');
      const headerHeight = header && getComputedStyle(header).position !== 'absolute'
        ? header.getBoundingClientRect().height : 0;
      const fixedFooter = host.ownerDocument.querySelector('app-footer');
      const bottom = fixedFooter?.getBoundingClientRect().top ?? window.innerHeight;
      const listTop = body.getBoundingClientRect().top;
      const footerHeight = footer?.getBoundingClientRect().height ?? 0;
      const bodyHeight = !options.panel && mobile ? bottom - listTop - footerHeight : body.clientHeight;
      const bodyStyle = getComputedStyle(body);
      const padding = parseFloat(bodyStyle.paddingTop) + parseFloat(bodyStyle.paddingBottom);
      const gap = content ? parseFloat(getComputedStyle(content).rowGap) || 0 : 0;
      const height = rowHeight || (mobile ? options.mobileRow ?? options.row : options.row);
      const rows = Math.floor((bodyHeight - padding - headerHeight + gap) / (height + gap));
      const size = Math.max(1, Math.min(50, rows));

      if (size !== pageSize) {
        pageSize = size;
        zone.run(() => onChange(size));
      }
    };

    function schedule(): void {
      clearTimeout(timer);
      timer = setTimeout(measure, 100);
    }

    const resize = new ResizeObserver(schedule);
    resize.observe(body);
    const changes = new MutationObserver(schedule);
    changes.observe(body, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    // Details toggles can move a naturally scrolling list without resizing its body.
    host.addEventListener('toggle', schedule, true);
    schedule();

    lifetime.onDestroy(() => {
      clearTimeout(timer);
      resize.disconnect();
      changes.disconnect();
      window.removeEventListener('resize', schedule);
      host.removeEventListener('toggle', schedule, true);
    });
  }));
}
