import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

import { HttpClientService } from '../../../common/services/http-client.service';

export interface ProductFilters {
  categoryId: number | null;
  searchTerm: string;
  minPrice: number | null;
  maxPrice: number | null;
  stockStatus: '' | 'InStock' | 'LowStock' | 'OutOfStock';
  sortBy: string;
  sortDescending: boolean;
  pageSize: number;
}

@Injectable({ providedIn: 'root' })
export class ProductsService {
  private readonly api = inject(HttpClientService);

  getProducts(pageNumber: number, filters: ProductFilters) {
    let params = new HttpParams()
      .set('pageNumber', pageNumber)
      .set('pageSize', filters.pageSize)
      .set('sortBy', filters.sortBy)
      .set('sortDescending', filters.sortDescending);

    const search = filters.searchTerm.trim();

    if (search) {
      params = params.set('searchTerm', search);
    }

    if (filters.stockStatus) {
      params = params.set('stockStatus', filters.stockStatus);
    }

    if (filters.categoryId !== null) {
      params = params.set('categoryId', filters.categoryId);
    }

    if (filters.minPrice !== null) {
      params = params.set('minPrice', filters.minPrice);
    }

    if (filters.maxPrice !== null) {
      params = params.set('maxPrice', filters.maxPrice);
    }

    return this.api.get('products', params);
  }

  getCategories() {
    const params = new HttpParams().set('pageNumber', -1);
    return this.api.get('categories', params);
  }

  getById(id: number) {
    return this.api.get(`products/${id}`);
  }

  delete(id: number) {
    return this.api.post("products/delete/" + id, null);
  }

  save(id: number, product: object) {
    const path = id === 0 ? 'products/add' : `products/add/${id}`;
    return this.api.post(path, product);
  }
}
