import { adaptivePageSize } from '../../common/utils/adaptive-page-size';
import { ToastService } from '../../common/components/toast/toast.service';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize, timer, type Subscription } from 'rxjs';

import { getApiMessage } from '../../common/utils/api-message';
import { CategoriesService, type Category } from './services/categories.service';

import { ImageManagerComponent } from '../../common/components/image-manager/image-manager.component';
import { ImageThumbnailComponent } from '../../common/components/image-thumbnail/image-thumbnail.component';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-categories',
  standalone: true,
  imports: [FormsModule, ImageManagerComponent, ImageThumbnailComponent],
  templateUrl: './categories.component.html',
  styleUrl: './categories.component.css',
})
export class CategoriesComponent {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly toast = inject(ToastService);
  @ViewChild(ImageManagerComponent) private imageManager?: ImageManagerComponent;

  get imageUploadInProgress(): boolean {
    return this.imageManager?.busy() ?? false;
  }


  private readonly service = inject(CategoriesService);
  private readonly destroyRef = inject(DestroyRef);

  private listRequest?: Subscription;
  private filterRequest?: Subscription;
  search = '';
  pageSize = 0;

  categories: Category[] = [];
  pageNumber = 1;
  totalCount = 0;
  totalPages = 0;
  hasNextPage = false;

  isLoading = true;
  saving = false;
  deletingId: number | null = null;

  listError = '';
  editError = '';
  deleteError = '';


  editingId: number | null = null;
  private closeAfterImageUpload = false;
  editingImagePath: string | null = null;
  name = '';
  description = '';

  get isBusy(): boolean {
    return this.isLoading || this.saving || this.deletingId !== null;
  }

  constructor() {
    adaptivePageSize({ row: 58 }, size => { this.pageSize = size; this.loadCategories(1); });
  }


  changeSearch(value: string): void {
    this.search = value;
    this.filterRequest?.unsubscribe();
    if (value.trim()) {
      this.filterRequest = timer(300).pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.loadCategories(1));
    } else {
      this.loadCategories(1);
    }
  }

  loadCategories(page = this.pageNumber): void {
    if (!this.pageSize) return;
    if (page < 1) {
      return;
    }

    this.listRequest?.unsubscribe();
    this.pageNumber = page;
    this.isLoading = true;
    this.listError = '';
    this.changeDetector.markForCheck();

    this.listRequest = this.service.getList(page, this.pageSize, this.search)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.isLoading = false;
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          if (!Array.isArray(response?.items)) {
            this.listError = 'The category list could not be read.';
            return;
          }

          this.categories = response.items;
          this.pageNumber = response.pageNumber;
          this.totalCount = response.totalCount;
          this.totalPages = response.totalPages;
          this.hasNextPage = response.hasNextPage;
        },
        error: (error: unknown) => {
          this.listError = getApiMessage(error, 'Unable to load categories.');
        },
      });
  }

  openEditor(dialog: HTMLDialogElement, category?: Category): void {
    if (this.isBusy || dialog.open) {
      return;
    }

    this.closeAfterImageUpload = false;
    this.editingId = category?.id ?? null;
    this.editingImagePath = category?.imagePath ?? null;
    this.name = category?.name ?? '';
    this.description = category?.description ?? '';
    this.editError = '';
    this.deleteError = '';

    dialog.showModal();
  }

  closeEditor(dialog: HTMLDialogElement): void {
    if (!this.saving && !this.imageUploadInProgress) {
      dialog.close();
    }
  }

  onEditorCancel(event: Event): void {
    if (this.saving || this.imageUploadInProgress) {
      event.preventDefault();
    }
  }

  saveCategory(dialog: HTMLDialogElement): void {
    if (!dialog.open || this.isBusy || this.imageUploadInProgress) {
      return;
    }

    const name = this.name.trim();
    const description = this.description.trim();

    if (!name || name.length > 100 || description.length > 500) {
      this.editError = 'Enter a name up to 100 characters and a description up to 500 characters.';
      return;
    }

    const id = this.editingId;
    this.saving = true;
    this.editError = '';

    this.service.save(id, { name, description: description || null })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.saving = false;
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          if (response?.success !== true) {
            this.toast.error('Category', getApiMessage(response, 'Unable to save the category.'));
            return;
          }

          this.toast.success('Category', getApiMessage(response, 'Category saved.'));
          if (id === null && this.imageManager?.previews().length && Number.isInteger(response.entityId)) {
            this.closeAfterImageUpload = true;
            this.editingId = response.entityId;
          } else {
            dialog.close();
          }

          const page = id === null
            ? Math.ceil((this.totalCount + 1) / this.pageSize)
            : this.pageNumber;

          this.loadCategories(page);
        },
        error: (error: unknown) => {
          this.toast.error('Category', getApiMessage(error, 'Unable to save the category.'));
        },
      });
  }

  updateCategoryThumbnail(path: string | null, dialog: HTMLDialogElement): void {
    this.editingImagePath = path;
    this.categories = this.categories.map(category =>
      category.id === this.editingId ? { ...category, imagePath: path } : category);
    if (path && this.closeAfterImageUpload) {
      this.closeAfterImageUpload = false;
      dialog.close();
    }
  }

  categoryToDelete: Category | null = null;

  openDeleteDialog(category: Category, dialog: HTMLDialogElement): void {
    if (this.isBusy) return;
    this.categoryToDelete = category;
    this.deleteError = '';
    dialog.showModal();
  }

  onDeleteCancel(event: Event): void {
    if (this.deletingId !== null) event.preventDefault();
  }

  confirmDelete(dialog: HTMLDialogElement): void {
    const category = this.categoryToDelete;
    if (!category || this.isBusy) return;

    this.deletingId = category.id;
    this.deleteError = '';


    this.service.delete(category.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.deletingId = null;
          this.changeDetector.markForCheck();
        }),
      )
      .subscribe({
        next: (response) => {
          if (response?.success !== true) {
            this.toast.error('Category', getApiMessage(response, 'Unable to delete the category.'));
            return;
          }

          dialog.close();
          this.toast.success('Category', getApiMessage(response, 'Category deleted.'));

          const page = this.categories.length === 1 && this.pageNumber > 1
            ? this.pageNumber - 1
            : this.pageNumber;

          this.loadCategories(page);
        },
        error: (error: unknown) => {
          this.toast.error('Category', getApiMessage(error, 'Unable to delete the category.'));
        },
      });
  }
}

