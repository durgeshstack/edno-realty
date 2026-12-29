import type { FastifyInstance } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import {
  createFestiveCampaignHandler,
  deleteFestiveCampaignHandler,
  generateCampaignAiBannerHandler,
  generateStandaloneAiAssetHandler,
  getActiveFestiveHandler,
  getFestiveFileHandler,
  listFestiveCampaignsHandler,
  updateFestiveCampaignHandler,
} from './festive-campaigns.controller.js';

export async function festiveCampaignsPublicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/festive-active', getActiveFestiveHandler);
  app.get('/festive-active/files/:fileId', getFestiveFileHandler);
}

export async function festiveCampaignsAdminRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    listFestiveCampaignsHandler,
  );
  app.post(
    '/',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    createFestiveCampaignHandler,
  );
  app.put(
    '/:id',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    updateFestiveCampaignHandler,
  );
  app.delete(
    '/:id',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    deleteFestiveCampaignHandler,
  );
  app.post(
    '/generate-ai-asset',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    generateStandaloneAiAssetHandler,
  );
  app.post(
    '/:id/generate-ai-banner',
    { preHandler: [authenticate, requireRoles('super_admin')] },
    generateCampaignAiBannerHandler,
  );
}
