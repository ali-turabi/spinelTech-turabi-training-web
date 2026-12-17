import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

import { HttpClientService } from '../../../common/services/http-client.service';

interface UpdateOrderStatusResult {
  success: boolean;
  toast?: { code: 'UI_STATUS_UPDATED'; title: string; message: string } | null;
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly api = inject(HttpClientService);

  getAdminOrders(
    pageNumber = 1,
    pageSize = 10,
    status: number | null = null,
    orderId: number | null = null,
    customerId: number | null = null,
  ): Observable<any> {
    let params = new HttpParams()
      .set('pageNumber', pageNumber)
      .set('pageSize', pageSize);

    if (status !== null) {
      params = params.set('status', status);
    }

    if (orderId !== null) params = params.set('orderId', orderId);
    if (customerId !== null) params = params.set('customerId', customerId);
    return this.api.get('Orders/admin/all', params);
  }

  getOrderStatuses(): Observable<any> {
    const params = new HttpParams()
      .set('type', 'ORDER_STATUS')
      .set('isActive', true)
      .set('pageNumber', 1)
      .set('pageSize', 50);

    return this.api.get('system-lookups', params);
  }

  getDetails(orderId: number) {
    return this.api.get(`Orders/admin/${orderId}`);
  }

  markRead(orderId: number): Observable<void> {
    return this.api.post("Orders/admin/" + orderId + "/read", null);
  }

  updateStatus(orderId: number, status: number): Observable<UpdateOrderStatusResult> {
    return this.api.post<UpdateOrderStatusResult>(`Orders/update-status/${orderId}`, { status });
  }
}
