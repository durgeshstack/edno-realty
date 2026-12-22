import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { employeesController } from './employees.controller.js';

export async function employeesRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  app.get('/', { preHandler }, employeesController.list);
  app.get('/export', { preHandler }, employeesController.exportExcel);
  app.post('/', { preHandler }, employeesController.create);
  app.get('/:id', { preHandler }, employeesController.getById);
  app.patch('/:id', { preHandler }, employeesController.update);
  app.patch('/:id/status', { preHandler }, employeesController.updateStatus);
  app.delete('/:id', { preHandler }, employeesController.softDelete);
  app.post('/:id/resend-invite', { preHandler }, employeesController.resendInvite);
  app.post('/:id/force-logout', { preHandler }, employeesController.forceLogout);
}
