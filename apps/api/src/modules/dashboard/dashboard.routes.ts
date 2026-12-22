import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { dashboardController } from './dashboard.controller.js';

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];
  const cityAdminPreHandler = [authenticate, requireRoles('city_admin')];

  app.get('/super-admin/filter-options', { preHandler }, dashboardController.filterOptions);
  app.get('/super-admin/summary', { preHandler }, dashboardController.summary);
  app.get('/super-admin/lead-funnel', { preHandler }, dashboardController.leadFunnel);
  app.get('/super-admin/commission', { preHandler }, dashboardController.commission);
  app.get('/super-admin/finance', { preHandler }, dashboardController.finance);
  app.get('/super-admin/city-performance', { preHandler }, dashboardController.cityPerformance);
  app.get('/super-admin/top-partners', { preHandler }, dashboardController.topPartners);
  app.get(
    '/super-admin/employee-performance',
    { preHandler },
    dashboardController.employeePerformance,
  );
  app.get('/super-admin/activity-feed', { preHandler }, dashboardController.activityFeed);
  app.get('/super-admin/alerts', { preHandler }, dashboardController.alerts);

  app.get(
    '/city-admin/summary',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminSummary,
  );
  app.get(
    '/city-admin/lead-funnel',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminLeadFunnel,
  );
  app.get(
    '/city-admin/commission',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminCommission,
  );
  app.get(
    '/city-admin/top-employees',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminTopEmployees,
  );
  app.get(
    '/city-admin/top-partners',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminTopPartners,
  );
  app.get(
    '/city-admin/project-performance',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminProjectPerformance,
  );
  app.get(
    '/city-admin/pending-actions',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminPendingActions,
  );
  app.get(
    '/city-admin/activity-feed',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminActivityFeed,
  );
  app.get(
    '/city-admin/export/pdf',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminExportPdf,
  );
  app.get(
    '/city-admin/export/excel',
    { preHandler: cityAdminPreHandler },
    dashboardController.cityAdminExportExcel,
  );
}
