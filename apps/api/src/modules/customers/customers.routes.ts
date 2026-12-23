import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { customersController } from './customers.controller.js';

export async function customersRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  app.get('/', { preHandler }, customersController.list);
  app.get('/stats', { preHandler }, customersController.stats);
  app.get('/export', { preHandler }, customersController.exportExcel);
  app.get('/:id', { preHandler }, customersController.getById);
  app.patch('/:id', { preHandler }, customersController.update);
  app.get('/:id/timeline', { preHandler }, customersController.timeline);
  app.get('/:id/leads', { preHandler }, customersController.leads);
  app.get('/:id/bookings', { preHandler }, customersController.bookings);
  app.get('/:id/communications', { preHandler }, customersController.communications);
  app.get('/:id/edit-history', { preHandler }, customersController.editHistory);
}
