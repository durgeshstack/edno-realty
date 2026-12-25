import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { salesExecutiveDashboardController } from './sales-executive-dashboard.controller.js';

export async function salesExecutiveDashboardRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_executive')];

  app.get('/summary', { preHandler }, salesExecutiveDashboardController.summary);
  app.get('/today-site-visits', { preHandler }, salesExecutiveDashboardController.todaySiteVisits);
  app.get(
    '/upcoming-site-visits',
    { preHandler },
    salesExecutiveDashboardController.upcomingSiteVisits,
  );
  app.get('/new-leads', { preHandler }, salesExecutiveDashboardController.newLeads);
  app.get(
    '/bookings-in-progress',
    { preHandler },
    salesExecutiveDashboardController.bookingsInProgress,
  );
  app.get('/status-breakdown', { preHandler }, salesExecutiveDashboardController.statusBreakdown);
  app.get('/performance', { preHandler }, salesExecutiveDashboardController.performance);
  app.get('/activity-feed', { preHandler }, salesExecutiveDashboardController.activityFeed);
  app.post(
    '/site-visits/:id/complete',
    { preHandler },
    salesExecutiveDashboardController.completeSiteVisit,
  );
}
