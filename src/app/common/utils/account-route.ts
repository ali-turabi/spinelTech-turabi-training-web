export function profileRouteForRole(role: string): string {
  return role.trim().toUpperCase() === 'ADMIN' ? '/admin/profile' : '/account/profile';
}
