import { HttpEventType } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, ViewChild, inject, input, output, signal, type OnChanges, type OnDestroy, type SimpleChanges } from '@angular/core';
import { finalize, Subscription } from 'rxjs';
import { ToastService } from '../toast/toast.service';
import { HttpClientService } from '../../services/http-client.service';
import { getApiMessage } from '../../utils/api-message';
import type { ImageKind, ProductImage } from '../../utils/image-url';
import { ImageThumbnailComponent } from '../image-thumbnail/image-thumbnail.component';

interface ImageResponse {
  success: boolean;
  data: ProductImage[] | string | null;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-image-manager',
  standalone: true,
  imports: [ImageThumbnailComponent],
  templateUrl: './image-manager.component.html',
  styleUrl: './image-manager.component.css',
})
export class ImageManagerComponent implements OnChanges, OnDestroy {
  private readonly api = inject(HttpClientService);
  private readonly toast = inject(ToastService);
  private readonly requests = new Subscription();
  private galleryRequest?: Subscription;
  @ViewChild('picker') private picker!: ElementRef<HTMLInputElement>;
  @ViewChild('cropDialog') private cropDialog!: ElementRef<HTMLDialogElement>;

  readonly kind = input.required<ImageKind>();
  readonly ownerId = input<number | null>(null);
  readonly initialPath = input<string | null>(null);
  readonly changed = output<string | null>();

  readonly images = signal<ProductImage[]>([]);
  readonly previews = signal<{ file: File; url: string }[]>([]);
  readonly replacement = signal<number | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly progress = signal<number | null>(null);
  readonly error = signal('');

  get canUpload(): boolean {
    return this.kind() === 'user' || this.ownerId() !== null;
  }

  get multiple(): boolean {
    return this.kind() === 'product' && this.replacement() === null;
  }

  private get endpoint(): string {
    if (this.kind() === 'product') return 'products/' + this.ownerId() + '/images';
    if (this.kind() === 'category') return 'categories/' + this.ownerId() + '/image';
    return 'account/profile/image';
  }

  ngOnChanges(changes: SimpleChanges): void {
    const owner = changes['ownerId'];
    if (!owner) return;

    this.galleryRequest?.unsubscribe();
    if (owner.previousValue == null && this.ownerId() !== null && this.previews().length) {
      // Wait for the parent editor to finish its save and render the new owner ID.
      queueMicrotask(() => { if (!this.requests.closed) this.upload(); });
    } else {
      this.clearSelection();
      this.replacement.set(null);
      this.images.set([]);
      if (this.kind() === 'product' && this.canUpload) this.loadGallery();
    }
  }

  ngOnDestroy(): void {
    this.requests.unsubscribe();
    this.clearSelection();
  }

  loadGallery(): void {
    if (!this.canUpload || this.loading() || this.busy()) return;
    this.loading.set(true);
    this.error.set('');
    const request = this.api.get<ImageResponse>(this.endpoint).pipe(
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: result => {
        if (result.success && Array.isArray(result.data)) this.images.set(result.data);
        else this.error.set('Could not load the product images.');
      },
      error: () => this.error.set('Could not load the product images.'),
    });
    this.galleryRequest = request;
    this.requests.add(request);
  }

  openPicker(): void {
    if (!this.busy() && !this.loading()) this.picker.nativeElement.click();
  }

  openReplacement(id: number): void {
    this.clearSelection();
    this.replacement.set(id);
    this.openPicker();
  }

  cancelSelection(): void {
    this.clearSelection();
    this.replacement.set(null);
    this.error.set('');
  }

  choose(files: FileList | null): void {
    if (this.busy() || this.loading() || !files?.length) return;
    const selected = Array.from(files);
    const max = this.multiple ? 8 - this.images().length : 1;
    const invalid = selected.some(file => !/\.(jpe?g|jfif|png|webp)$/i.test(file.name) || file.size === 0 || file.size > 5 * 1024 * 1024);
    if (selected.length > max || invalid) {
      void this.toast.fromTemplate('warning', max < 1 ? 'UI_IMAGE_LIMIT' : 'UI_IMAGE_SELECTION', { Quantity: max });
      return;
    }

    this.clearSelection();
    this.error.set('');
    this.previews.set(selected.map(file => ({ file, url: URL.createObjectURL(file) })));
    if (this.kind() === 'user') this.cropDialog.nativeElement.showModal();
    else if (this.canUpload) this.upload();
  }

  drop(event: DragEvent): void {
    event.preventDefault();
    this.choose(event.dataTransfer?.files ?? null);
  }

  removePreview(index: number): void {
    const items = [...this.previews()];
    const removed = items.splice(index, 1)[0];
    if (!removed) return;
    URL.revokeObjectURL(removed.url);
    this.previews.set(items);
  }

  upload(): void {
    if (!this.canUpload || this.loading() || this.busy() || !this.previews().length) return;

    const form = new FormData();
    for (const { file } of this.previews()) form.append(this.multiple ? 'files' : 'file', file);
    const replacement = this.replacement();
    const url = replacement === null ? this.endpoint : this.endpoint + '/' + replacement + '/replace';
    this.busy.set(true);
    this.error.set('');
    this.progress.set(0);

    this.requests.add(this.api.upload<ImageResponse>(url, form).pipe(
      finalize(() => { this.progress.set(null); this.busy.set(false); }),
    ).subscribe({
      next: event => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.progress.set(Math.round(100 * event.loaded / event.total));
        }
        if (event.type === HttpEventType.Response) {
          if (this.applyResult(event.body)) {
            this.cancelSelection();
            if (this.kind() === 'user') this.cropDialog.nativeElement.close();
          } else {
            this.uploadFailed(event.body);
          }
        }
      },
      error: error => this.uploadFailed(error),
    }));
  }

  removeImage(id?: number): void {
    this.change(id === undefined ? 'delete' : id + '/delete');
  }

  setPrimary(id: number): void {
    this.change(id + '/primary');
  }

  move(index: number, offset: number): void {
    const ids = this.images().map(item => item.id);
    const target = index + offset;
    if (target < 0 || target >= ids.length) return;
    const id = ids[index];
    ids[index] = ids[target];
    ids[target] = id;
    this.change('reorder', ids);
  }

  private change(action: string, body: number[] | null = null): void {
    if (!this.canUpload || this.busy() || this.loading()) return;
    this.busy.set(true);
    this.error.set('');
    this.requests.add(this.api.post<ImageResponse>(this.endpoint + '/' + action, body).pipe(
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: result => { if (!this.applyResult(result)) this.updateFailed(); },
      error: () => this.updateFailed(),
    }));
  }

  private applyResult(result: ImageResponse | null): boolean {
    if (!result?.success) return false;
    if (this.kind() === 'product') {
      if (!Array.isArray(result.data)) return false;
      this.images.set(result.data);
      this.changed.emit(result.data.find(image => image.isPrimary)?.imagePath ?? null);
    } else {
      const path = typeof result.data === 'string' ? result.data : null;
      void this.toast.fromTemplate('success', path ? 'UI_PHOTO_UPDATED' : 'UI_PHOTO_REMOVED');
      this.changed.emit(path);
    }
    return true;
  }

  private uploadFailed(error: unknown): void {
    this.error.set(getApiMessage(error, 'Could not upload the image.'));
    void this.toast.fromTemplate('error', 'UI_IMAGE_UPLOAD_FAILED');
  }

  private updateFailed(): void {
    this.error.set('Could not update the image.');
    void this.toast.fromTemplate('error', 'UI_IMAGE_UPDATE_FAILED');
  }

  private clearSelection(): void {
    for (const item of this.previews()) URL.revokeObjectURL(item.url);
    this.previews.set([]);
  }
}
