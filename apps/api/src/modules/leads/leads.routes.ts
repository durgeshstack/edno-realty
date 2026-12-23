import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { leadsController } from './leads.controller.js';

export async function leadsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  app.get('/', { preHandler }, leadsController.list);
  app.get('/stats', { preHandler }, leadsController.stats);
  app.get('/export', { preHandler }, leadsController.exportExcel);
  app.get('/duplicate-queue', { preHandler }, leadsController.duplicateQueue);
  app.post('/duplicate/:id/resolve', { preHandler }, leadsController.resolveDuplicate);
  app.get('/:id', { preHandler }, leadsController.getById);
  app.patch('/:id/assign', { preHandler }, leadsController.assign);
  app.patch('/:id/status', { preHandler }, leadsController.changeStatus);
  app.post('/:id/transfer', { preHandler }, leadsController.transfer);
  app.get('/:id/timeline', { preHandler }, leadsController.timeline);
  app.get('/:id/site-visits', { preHandler }, leadsController.siteVisits);
  app.get('/:id/communications', { preHandler }, leadsController.communications);
}
