import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

import { HttpClientService } from '../../../common/services/http-client.service';

export interface CategoryInput {
  name: string;
  description: string | null;
}

export interface Category extends CategoryInput {
  id: number;
  imagePath?: string | null;
}

@Injectable({ providedIn: 'root' })
export class CategoriesService {
  private readonly api = inject(HttpClientService);
  private readonly path = 'categories';

  getList(pageNumber: number, pageSize: number, search = '') {
    const params = new HttpParams()
      .set('pageNumber', pageNumber)
      .set('pageSize', pageSize)
      .set('search', search.trim());

    return this.api.get(this.path, params);
  }

  save(id: number | null, category: CategoryInput) {
    const path = id === null
      ? `${this.path}/add`
      : `${this.path}/add/${id}`;

    return this.api.post(path, category);
  }

  delete(id: number) {
    return this.api.post(`${this.path}/delete`, { id });
  }
}