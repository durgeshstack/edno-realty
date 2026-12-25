import type { FastifyInstance } from 'fastify';
import { CUSTOMER_PROJECTS_RATE_LIMIT } from './customer-projects.constants.js';
import {
  getProjectDetailHandler,
  getProjectMapHandler,
  getProjectMediaHandler,
  getProjectUnitsHandler,
  getSimilarProjectsHandler,
} from './customer-projects.controller.js';

/**
 * Public customer property detail endpoints (CP-02, guest browse — no auth required).
 */
export async function customerProjectsRoutes(app: FastifyInstance): Promise<void> {
  const rateLimitConfig = { config: { rateLimit: CUSTOMER_PROJECTS_RATE_LIMIT } };

  app.get('/:id/units', rateLimitConfig, getProjectUnitsHandler);
  app.get('/:id/media', rateLimitConfig, getProjectMediaHandler);
  app.get('/:id/similar', rateLimitConfig, getSimilarProjectsHandler);
  app.get('/:id/map', rateLimitConfig, getProjectMapHandler);
  app.get('/:idOrSlug', rateLimitConfig, getProjectDetailHandler);
}
