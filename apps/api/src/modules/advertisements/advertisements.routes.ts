import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import {
  approveAdminAdHandler,
  createAdminAdHandler,
  createBuilderAdHandler,
  deleteAdminAdHandler,
  deleteBuilderAdHandler,
  getAdFileHandler,
  getPublicActiveAdsHandler,
  listAdminAdsHandler,
  listBuilderAdsHandler,
  rejectAdminAdHandler,
  submitBuilderAdHandler,
  toggleAdminAdActiveHandler,
  toggleBuilderAdActiveHandler,
  updateAdminAdHandler,
  updateBuilderAdHandler,
  uploadAdMediaHandler,
} from './advertisements.controller.js';

export async function advertisementsPublicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/advertisements/active', getPublicActiveAdsHandler);
  app.get('/advertisements/files/:fileId', getAdFileHandler);
}

export async function advertisementsBuilderRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('builder'));

  app.get('/', listBuilderAdsHandler);
  app.post('/', createBuilderAdHandler);
  app.post('/upload-media', uploadAdMediaHandler);
  app.put('/:id', updateBuilderAdHandler);
  app.post('/:id/submit', submitBuilderAdHandler);
  app.post('/:id/toggle-active', toggleBuilderAdActiveHandler);
  app.delete('/:id', deleteBuilderAdHandler);
}

export async function advertisementsAdminRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);
  app.addHook('preHandler', requireRoles('super_admin'));

  app.get('/', listAdminAdsHandler);
  app.post('/', createAdminAdHandler);
  app.post('/upload-media', uploadAdMediaHandler);
  app.put('/:id', updateAdminAdHandler);
  app.post('/:id/approve', approveAdminAdHandler);
  app.post('/:id/reject', rejectAdminAdHandler);
  app.post('/:id/toggle-active', toggleAdminAdActiveHandler);
  app.delete('/:id', deleteAdminAdHandler);
}
