import { ToastService } from '../toast/toast.service';
import { HttpEventType } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, output, signal, viewChild, type OnChanges, type SimpleChanges } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ImageApiService, type ProductImage } from '../../services/image-api.service';
import { getApiMessage } from '../../utils/api-message';
import { ImageThumbnailComponent } from '../image-thumbnail/image-thumbnail.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-image-manager',
  standalone: true,
  imports: [ImageThumbnailComponent],
  templateUrl: './image-manager.component.html',
  styleUrl: './image-manager.component.css',
})
export class ImageManagerComponent implements OnChanges {
  private readonly toast = inject(ToastService);
  private readonly api = inject(ImageApiService);
  private readonly lifetime = inject(DestroyRef);
  readonly kind = input.required<'product' | 'category' | 'user'>();
  readonly autoUpload = input(false);
  readonly ownerId = input<number | null>(null);
  readonly initialPath = input<string | null>(null);
  private readonly picker = viewChild.required<ElementRef<HTMLInputElement>>('picker');
  readonly changed = output<string | null>();
  readonly images = signal<ProductImage[]>([]);
  readonly previews = signal<{ file: File; url: string }[]>([]);
  readonly path = signal<string | null>(null);
  readonly replacement = signal<number | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly progress = signal<number | null>(null);
  readonly error = signal('');
  private readonly cropDialog = viewChild.required<ElementRef<HTMLDialogElement>>('cropDialog');

  constructor() {
    this.lifetime.onDestroy(() => this.clearSelection());
  }

  get endpoint(): string {
    if (this.kind() === 'product') return `products/${this.ownerId()}/images`;
    if (this.kind() === 'category') return `categories/${this.ownerId()}/image`;
    return 'account/profile/image';
  }

  get canUpload(): boolean {
    return this.kind() === 'user' || !!this.ownerId();
  }

  ngOnChanges(changes: SimpleChanges): void {
    this.path.set(this.initialPath());
    const ownerChange = changes['ownerId'];
    if (this.autoUpload() && ownerChange && !ownerChange.previousValue &&
        this.ownerId() && this.previews().length) {
      queueMicrotask(() => this.upload());
      return;
    }

    if (this.kind() === 'product' && ownerChange) {
      this.images.set([]);
      this.loadGallery();
    }
  }

  loadGallery(): void {
    const id = this.ownerId();
    if (!id || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.api.gallery(id).pipe(
      takeUntilDestroyed(this.lifetime), finalize(() => this.loading.set(false)),
    ).subscribe({
      next: result => {
        if (result?.success) this.images.set(result.data);
        else this.error.set('Could not load the product images.');
      },
      error: (error: unknown) => this.error.set(getApiMessage(error, 'Could not load the product images.')),
    });
  }

  choose(files: FileList | null): void {
    if (this.busy() || this.loading() || !files?.length) return;
    const selected = Array.from(files);
    const max = this.kind() === 'product' && this.replacement() === null ? 8 - this.images().length : 1;
    if (selected.length > max || selected.some(f => !/\.(jpe?g|jfif|png|webp)$/i.test(f.name) || f.size === 0 || f.size > 5242880)) {
      this.toast.warning('Image selection invalid', max < 1 ? 'Remove an image before adding another.' :
        `Select up to ${max} JPEG, JFIF, PNG, or WebP images, each no larger than 5 MB.`);
      return;
    }
    this.clearSelection();
    this.error.set('');
    this.previews.set(selected.map(file => ({ file, url: URL.createObjectURL(file) })));
    if (this.kind() === 'user') {
      this.cropDialog().nativeElement.showModal();
    } else if (this.autoUpload() && this.canUpload) {
      this.upload();
    }
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.choose(event.dataTransfer?.files ?? null);
  }

  dismissCrop(): void {
    this.clearSelection();
    this.error.set('');
  }

  removePreview(index: number): void {
    const item = this.previews()[index];
    if (!item) return;
    URL.revokeObjectURL(item.url);
    this.previews.update(items => items.filter((_, i) => i !== index));
  }

  clearSelection(): void {
    for (const item of this.previews()) URL.revokeObjectURL(item.url);
    this.previews.set([]);
  }

  selectReplacement(id: number | null): void {
    this.clearSelection();
    this.replacement.set(id);
  }

  openPicker(): void {
    this.picker().nativeElement.click();
  }

  openReplacement(id: number): void {
    this.selectReplacement(id);
    this.error.set('');
    this.openPicker();
  }

  upload(): void {
    const files = this.previews().map(item => item.file);
    if (!this.canUpload || !files.length || this.busy() || this.loading()) return;
    const replace = this.replacement();
    const multiple = this.kind() === 'product' && replace === null;
    const url = replace === null ? this.endpoint : `${this.endpoint}/${replace}/replace`;
    this.busy.set(true);
    this.error.set('');
    this.progress.set(0);
    this.api.upload(url, files, multiple).pipe(
      takeUntilDestroyed(this.lifetime), finalize(() => this.busy.set(false)),
    ).subscribe({
      next: event => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.progress.set(Math.round(100 * event.loaded / event.total));
        } else if (event.type === HttpEventType.Response && this.accept(event.body)) {
          this.selectReplacement(null);
          if (this.kind() === 'user') this.cropDialog().nativeElement.close();
        }
      },
      error: (error: unknown) => this.toast.error('Image action failed', getApiMessage(error, 'Could not upload the image.')),
    });
  }

  action(action: string, body: unknown = null): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.progress.set(null);
    this.error.set('');
    this.api.change(`${this.endpoint}/${action}`, body).pipe(
      takeUntilDestroyed(this.lifetime), finalize(() => this.busy.set(false)),
    ).subscribe({
      next: result => this.accept(result),
      error: (error: unknown) => this.toast.error('Image action failed', getApiMessage(error, 'Could not update the image.')),
    });
  }

  move(index: number, offset: number): void {
    const ids = this.images().map(item => item.id);
    const target = index + offset;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    this.action('reorder', ids);
  }

  private accept(result: { success?: boolean; data?: unknown } | null): boolean {
    if (!result?.success) {
      this.toast.error('Image action failed', getApiMessage(result, 'Could not update the image.'));
      return false;
    }
    if (this.kind() === 'product') {
      const images = result.data as ProductImage[];
      this.images.set(images);
      this.changed.emit(images.find(image => image.isPrimary)?.imagePath ?? null);
    } else {
      const path = typeof result.data === 'string' ? result.data : null;
      this.path.set(path);
      this.toast.success(path ? 'Photo updated' : 'Photo removed', getApiMessage(result, path ? 'Your photo was saved.' : 'Your photo was removed.'));
      this.changed.emit(path);
    }
    return true;
  }
}
