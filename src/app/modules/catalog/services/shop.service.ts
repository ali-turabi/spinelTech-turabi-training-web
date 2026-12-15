import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { HttpClientService } from '../../../common/services/http-client.service';
import type { ProductImage } from '../../../common/services/image-api.service';
import type { OrderDetails } from '../../orders/order-details-dialog/order-details-dialog.component';

export interface CartItem {
  id: number;
  productId: number;
  productName: string;
  productImagePath: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Cart {
  cartId: number;
  items: CartItem[];
  totalAmount: number;
}

export interface CustomerOrder {
  id: number;
  orderDate: string;
  totalAmount: number;
  status: string;
}

export type CustomerOrderDetails = OrderDetails & { id: number; statusId: number };
export type OrderStatus = { id: number; label: string };

interface CustomerOrderPage {
  items: CustomerOrder[];
  totalCount: number;
  pageNumber: number;
  totalPages: number;
}

interface ShopResult {
  success: boolean;
  entityId: number | null;
  message: string | null;
  errors: string[];
}

@Injectable({ providedIn: 'root' })
export class ShopService {
  private readonly api = inject(HttpClientService);
  cart() { return this.api.get<Cart>('cart'); }
  add(productId: number) { return this.api.post<ShopResult>('cart/add', { productId, quantity: 1 }); }
  update(id: number, productId: number, quantity: number) {
    return this.api.post<ShopResult>(`cart/add/${id}`, { productId, quantity });
  }
  remove(id: number) { return this.api.post<ShopResult>(`cart/${id}/delete`, null); }
  checkout() { return this.api.post<ShopResult>('cart/checkout', null); }
  orders(page: number, orderId: number | null, status: number | null, pageSize = 10) {
    let params = new HttpParams().set('pageNumber', page).set('pageSize', pageSize);
    if (orderId !== null) params = params.set('orderId', orderId);
    if (status !== null) params = params.set('status', status);
    return this.api.get<CustomerOrderPage>('orders', params);
  }
  orderStatuses() { return this.api.get<OrderStatus[]>('orders/statuses'); }
  order(id: number) { return this.api.get<CustomerOrderDetails>(`orders/${id}`); }
  cancel(id: number) { return this.api.post<ShopResult>(`orders/cancel/${id}`, null); }
  gallery(id: number) { return this.api.get<{ success: boolean; data: ProductImage[] | null }>(`catalog/${id}/images`); }
}

