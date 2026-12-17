import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { ImageFallbackDirective } from '../../directives/image-fallback.directive';
import { HttpClientService } from '../../services/http-client.service';
import { imageUrl, type ImageKind } from '../../utils/image-url';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-image-thumbnail',
  standalone: true,
  imports: [ImageFallbackDirective],
  templateUrl: './image-thumbnail.component.html',
  styleUrl: './image-thumbnail.component.css',
})
export class ImageThumbnailComponent {
  private readonly api = inject(HttpClientService);
  readonly path = input<string | null | undefined>();
  readonly kind = input<ImageKind>('product');
  readonly alt = input('');
  get source(): string {
    return imageUrl(this.api.baseUrl, this.path(), this.kind());
  }

  get fallback(): string {
    return imageUrl(this.api.baseUrl, null, this.kind());
  }
}
