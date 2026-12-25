import type { FastifyInstance } from 'fastify';
import {
  CUSTOMER_MAPS_RATE_LIMIT,
  DISCOVERY_RATE_LIMIT,
} from './customer-discovery.constants.js';
import {
  autocompleteHandler,
  getFiltersHandler,
  getProjectDetailHandler,
  getStatsHandler,
  listCitiesHandler,
  reverseGeocodeHandler,
  searchProjectsHandler,
} from './customer-discovery.controller.js';

/**
 * Public customer discovery endpoints (guest browse — no authentication required).
 */
export async function customerDiscoveryRoutes(app: FastifyInstance): Promise<void> {
  const rateLimitConfig = { config: { rateLimit: DISCOVERY_RATE_LIMIT } };

  app.get('/projects', rateLimitConfig, searchProjectsHandler);
  app.get('/projects/:id', rateLimitConfig, getProjectDetailHandler);
  app.get('/cities', rateLimitConfig, listCitiesHandler);
  app.get('/filters', rateLimitConfig, getFiltersHandler);
  app.get('/stats', rateLimitConfig, getStatsHandler);
}

/**
 * Public customer maps proxy routes (Ola Maps credentials stay server-side only).
 */
export async function customerMapsRoutes(app: FastifyInstance): Promise<void> {
  const rateLimitConfig = { config: { rateLimit: CUSTOMER_MAPS_RATE_LIMIT } };

  app.get('/autocomplete', rateLimitConfig, autocompleteHandler);
  app.get('/reverse-geocode', rateLimitConfig, reverseGeocodeHandler);
}
