import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { autocompletePlaces, reverseGeocode } from './maps.service.js';

const autocompleteQuerySchema = z.object({
  q: z.string().trim().min(2).max(200),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
});

const reverseGeocodeQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export async function mapsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', authenticate);

  app.get('/autocomplete', async (request, reply) => {
    const query = parseOrThrow(autocompleteQuerySchema, request.query);
    const suggestions = await autocompletePlaces(query.q, query.lat, query.lng);
    return sendSuccess(reply, { suggestions });
  });

  app.get('/reverse-geocode', async (request, reply) => {
    const query = parseOrThrow(reverseGeocodeQuerySchema, request.query);
    const result = await reverseGeocode(query.lat, query.lng);
    return sendSuccess(reply, result);
  });
}
