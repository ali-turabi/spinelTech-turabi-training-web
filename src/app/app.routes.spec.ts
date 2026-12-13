import { roleGuard } from './common/guards/role.guard';
import { routes } from './app.routes';

describe('admin account routes', () => {
  const dashboardRoutes = routes.find(route =>
    route.children?.some(item => item.path === 'admin/profile'))?.children ?? [];

  it('exposes profile and sessions only through the Admin role guard', () => {
    for (const path of ['admin/profile', 'admin/sessions']) {
      const route = dashboardRoutes.find(item => item.path === path);

      expect(route).toBeDefined();
      expect(route?.canActivate).toContain(roleGuard);
      expect(route?.data?.['role']).toBe('Admin');
      expect(route?.loadComponent).toBeDefined();
    }
  });
});
