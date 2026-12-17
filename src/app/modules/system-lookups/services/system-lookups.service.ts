import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

import { HttpClientService } from '../../../common/services/http-client.service';

export interface LookupFilters {
  type: string;
  search: string;
  isActive: boolean | null;
  pageSize: number;
}

@Injectable({ providedIn: 'root' })
export class SystemLookupsService {
  private readonly api = inject(HttpClientService);

  getList(pageNumber: number, filters: LookupFilters) {
    let params = new HttpParams()
      .set('pageNumber', pageNumber)
      .set('pageSize', filters.pageSize);

    const search = filters.search.trim();
    if (filters.type) params = params.set('type', filters.type);
    if (search) {
      params = params.set('search', search);
    }

    if (filters.isActive !== null) {
      params = params.set('isActive', filters.isActive);
    }

    return this.api.get('system-lookups', params);
  }
  update(id: number, lookup: object) {
    return this.api.post(`system-lookups/add/${id}`, lookup);
  }
}
