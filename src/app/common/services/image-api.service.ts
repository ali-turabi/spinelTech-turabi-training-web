import { Injectable, inject } from '@angular/core';
import { HttpClientService } from './http-client.service';

export interface ProductImage {
  id: number;
  imagePath: string;
  isPrimary: boolean;
  displayOrder: number;
}

@Injectable({ providedIn: 'root' })
export class ImageApiService {
  private readonly api = inject(HttpClientService);

  publicUrl(path: string | null | undefined, fallback: 'product' | 'category' | 'user' | 'banner'): string {
    const relative = path && /^\/uploads\/(products|categories|banners)\/[a-f0-9]{32}\.(?:jpe?g|jfif|png|webp)$/i.test(path)
      ? path : `/uploads/defaults/${fallback}.svg`;
    return new URL(relative, this.api.baseUrl).href;
  }

  gallery(productId: number) {
    return this.api.get(`products/${productId}/images`);
  }

  upload(path: string, files: readonly File[], multiple: boolean) {
    const form = new FormData();
    for (const file of files) {
      // JFIF contains JPEG data. Use the JPEG extension accepted by the upload endpoint.
      const filename = file.name.replace(/\.jfif$/i, '.jpg');
      form.append(multiple ? 'files' : 'file', file, filename);
    }
    return this.api.upload(path, form);
  }

  change(path: string, body: unknown = null) {
    return this.api.post(path, body);
  }

  privateProfile() {
    return this.api.getBlob('account/profile/image');
  }
}
