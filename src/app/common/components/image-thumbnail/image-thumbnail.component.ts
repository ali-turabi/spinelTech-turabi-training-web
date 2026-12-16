import { ChangeDetectionStrategy, Component, inject, input, signal, effect } from '@angular/core';
import { ImageApiService } from '../../services/image-api.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-image-thumbnail',
  standalone: true,
  template: `
    <img [src]="source()" [alt]="alt()" loading="lazy" decoding="async"
      [class.image-loaded]="loadedSource() === source()" (load)="onLoad($event)"
      (error)="source.set(api.publicUrl(null, kind()))">
  `,
  styles: `
    :host { display: inline-block; inline-size: var(--thumbnail-size, 2.65rem); aspect-ratio: 1; flex: none; }
    img { scale: var(--thumbnail-zoom, 1); display: block; width: 100%; height: 100%; object-fit: var(--thumbnail-fit, cover); border-radius: 0.55rem; background: #edf2f8; }
  `,
})
export class ImageThumbnailComponent {
  readonly api = inject(ImageApiService);
  readonly path = input<string | null | undefined>();
  readonly kind = input<'product' | 'category' | 'user' | 'banner'>('product');
  readonly alt = input('');
  readonly source = signal('');
  readonly loadedSource = signal<string | null>(null);

  onLoad(event: Event): void {
    if ((event.target as HTMLImageElement).getAttribute('src') === this.source()) {
      this.loadedSource.set(this.source());
    }
  }

  constructor() {
    effect(() => this.source.set(this.api.publicUrl(this.path(), this.kind())));
  }
}


