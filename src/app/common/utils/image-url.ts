export interface ProductImage {
  id: number;
  imagePath: string;
  isPrimary: boolean;
}

export type ImageKind = 'product' | 'category' | 'user';

export function imageUrl(baseUrl: string, path: string | null | undefined, kind: ImageKind): string {
  const allowedPath = /^\/uploads\/(products|categories|banners|users)\/[a-f0-9]{32}\.(?:jpe?g|jfif|png|webp)$/i;
  const relative = path && allowedPath.test(path) ? path : "/uploads/defaults/" + kind + ".svg";
  return new URL(relative, baseUrl).href;
}
