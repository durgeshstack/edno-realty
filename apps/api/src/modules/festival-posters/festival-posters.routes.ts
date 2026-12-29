import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import {
  createPosterHandler,
  deletePosterHandler,
  generatePosterImageHandler,
  getActivePosterHandler,
  getPosterFileHandler,
  listPostersHandler,
  togglePosterHandler,
  updatePosterHandler,
  uploadPosterImageHandler,
} from './festival-posters.controller.js';

export async function festivalPostersRoutes(app: FastifyInstance): Promise<void> {
  // Public endpoints (no auth required)
  app.get('/active', getActivePosterHandler);
  app.get('/files/:fileId', getPosterFileHandler);

  // Super Admin management endpoints
  app.get('/', { preHandler: [authenticate, requireRoles('super_admin')] }, listPostersHandler);
  app.post('/', { preHandler: [authenticate, requireRoles('super_admin')] }, createPosterHandler);
  app.put('/:id', { preHandler: [authenticate, requireRoles('super_admin')] }, updatePosterHandler);
  app.patch(
    '/:id/toggle',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    togglePosterHandler,
  );
  app.post(
    '/generate-image',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    generatePosterImageHandler,
  );
  app.post(
    '/:id/image',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    uploadPosterImageHandler,
  );
  app.delete(
    '/:id',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    deletePosterHandler,
  );
}
