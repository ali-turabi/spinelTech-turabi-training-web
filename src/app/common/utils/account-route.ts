export type AccountPage = 'profile' | 'sessions';

export function accountRouteForRole(role: string, page: AccountPage): string {
  const root = role.trim().toUpperCase() === 'ADMIN' ? '/admin' : '/account';
  return `${root}/${page}`;
}
