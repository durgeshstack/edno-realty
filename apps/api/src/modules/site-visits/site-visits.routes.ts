import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { siteVisitsController } from './site-visits.controller.js';

export async function siteVisitsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  app.get('/', { preHandler }, siteVisitsController.list);
  app.get('/stats', { preHandler }, siteVisitsController.stats);
  app.get('/calendar', { preHandler }, siteVisitsController.calendar);
  app.get('/export', { preHandler }, siteVisitsController.exportExcel);
  app.get('/:id', { preHandler }, siteVisitsController.getById);
  app.post('/:id/cancel', { preHandler }, siteVisitsController.cancel);
  app.post('/:id/reassign', { preHandler }, siteVisitsController.reassign);
  app.post('/:id/reschedule', { preHandler }, siteVisitsController.reschedule);
  app.get('/:id/history', { preHandler }, siteVisitsController.history);
}
