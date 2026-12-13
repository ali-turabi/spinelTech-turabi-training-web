export type AccountRole = 'Admin' | 'Customer';

export function roleDashboardRoute(role: AccountRole): string {
  return role === 'Admin' ? '/admin/orders' : '/shop/catalog';
}
