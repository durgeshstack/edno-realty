import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { citiesController } from './cities.controller.js';

export async function citiesRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/states', { preHandler }, citiesController.listStates);
  app.get('/admins', { preHandler }, citiesController.listAdmins);
  app.get('/', { preHandler }, citiesController.listCities);
  app.get('/:id', { preHandler }, citiesController.getCity);
  app.post('/', { preHandler }, citiesController.createCity);
  app.patch('/:id', { preHandler }, citiesController.updateCity);
  app.delete('/:id', { preHandler }, citiesController.deleteCity);
  app.post('/:id/restore', { preHandler }, citiesController.restoreCity);
  app.post('/:id/assign-admin', { preHandler }, citiesController.assignAdmin);
  app.post('/:id/unassign-admin', { preHandler }, citiesController.unassignAdmin);
  app.post('/bulk-upload', { preHandler }, citiesController.bulkCreate);
}
