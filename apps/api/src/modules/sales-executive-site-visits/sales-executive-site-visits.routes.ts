import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { salesExecutiveSiteVisitsController } from './sales-executive-site-visits.controller.js';

export async function salesExecutiveSiteVisitsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('sales_executive')];

  // Static routes BEFORE /site-visits/:id and /leads/:id
  app.get('/leads/search', { preHandler }, salesExecutiveSiteVisitsController.searchLeads);
  app.get('/site-visits', { preHandler }, salesExecutiveSiteVisitsController.list);
  app.post('/site-visits', { preHandler }, salesExecutiveSiteVisitsController.create);
  app.get('/site-visits/filters', { preHandler }, salesExecutiveSiteVisitsController.filters);
  app.get('/site-visits/export', { preHandler }, salesExecutiveSiteVisitsController.exportExcel);
  app.get('/site-visits/calendar', { preHandler }, salesExecutiveSiteVisitsController.calendar);

  app.get('/site-visits/:id', { preHandler }, salesExecutiveSiteVisitsController.detail);
  app.post('/site-visits/:id/complete', { preHandler }, salesExecutiveSiteVisitsController.complete);
  app.post('/site-visits/:id/reschedule', { preHandler }, salesExecutiveSiteVisitsController.reschedule);
  app.post('/site-visits/:id/cancel', { preHandler }, salesExecutiveSiteVisitsController.cancel);
}
