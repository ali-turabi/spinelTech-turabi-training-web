import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { HttpClientService } from '../../../common/services/http-client.service';

@Injectable({ providedIn: 'root' })
export class ShopService {
  private readonly api = inject(HttpClientService);
  cart() { return this.api.get('cart'); }
  add(productId: number) { return this.api.post('cart/add', { productId, quantity: 1 }); }
  update(id: number, productId: number, quantity: number) {
    return this.api.post(`cart/add/${id}`, { productId, quantity });
  }
  remove(id: number) { return this.api.post(`cart/${id}/delete`, null); }
  checkout() { return this.api.post('cart/checkout', null); }
  orders(page: number, orderId: number | null, status: number | null, pageSize = 10) {
    let params = new HttpParams().set('pageNumber', page).set('pageSize', pageSize);
    if (orderId !== null) params = params.set('orderId', orderId);
    if (status !== null) params = params.set('status', status);
    return this.api.get('orders', params);
  }
  orderStatuses() { return this.api.get('orders/statuses'); }
  order(id: number) { return this.api.get(`orders/${id}`); }
  cancel(id: number) { return this.api.post(`orders/cancel/${id}`, null); }
  gallery(id: number) { return this.api.get(`catalog/${id}/images`); }
}

