import { accountRouteForRole } from './account-route';

describe('accountRouteForRole', () => {
  it('uses the protected Admin account paths', () => {
    expect(accountRouteForRole('Admin', 'profile')).toBe('/admin/profile');
    expect(accountRouteForRole(' ADMIN ', 'sessions')).toBe('/admin/sessions');
  });

  it('keeps customer account paths under account', () => {
    expect(accountRouteForRole('Customer', 'profile')).toBe('/account/profile');
    expect(accountRouteForRole('Customer', 'sessions')).toBe('/account/sessions');
  });
});
