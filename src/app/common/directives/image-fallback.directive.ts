import { Directive, ElementRef, inject, input } from '@angular/core';

@Directive({
  selector: 'img[appImageFallback]',
  standalone: true,
  host: { '(error)': 'useFallback()' },
})
export class ImageFallbackDirective {
  private readonly image = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
  readonly appImageFallback = input.required<string>();

  useFallback(): void {
    const fallback = this.appImageFallback();
    if (this.image.getAttribute('src') !== fallback) this.image.src = fallback;
  }
}
