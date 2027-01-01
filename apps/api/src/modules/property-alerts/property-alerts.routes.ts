import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  subscribePropertyAlert,
  unsubscribePropertyAlert,
} from './property-alerts.service.js';

const subscribeSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  name: z.string().trim().max(150).optional().nullable(),
  mobile: z
    .string()
    .trim()
    .regex(/^[+]?[\d\s-]{10,15}$/, 'Please enter a valid mobile number')
    .optional()
    .or(z.literal(''))
    .nullable(),
  city_id: z.coerce.number().int().positive('Please select a city'),
  property_type: z.string().trim().max(60).optional().nullable(),
  locality: z.string().trim().max(150).optional().nullable(),
  budget_min: z.coerce.number().nonnegative().optional().nullable(),
  budget_max: z.coerce.number().nonnegative().optional().nullable(),
});

const unsubscribeQuerySchema = z.object({
  token: z.string().trim().min(10, 'Invalid unsubscribe token'),
});

export async function propertyAlertsPublicRoutes(app: FastifyInstance): Promise<void> {
  app.post('/property-alerts', async (req: FastifyRequest, reply: FastifyReply) => {
    const body = parseOrThrow(subscribeSchema, req.body ?? {});
    const res = await subscribePropertyAlert(body);
    return sendCreated(reply, res, res.message);
  });

  app.get('/property-alerts/unsubscribe', async (req: FastifyRequest, reply: FastifyReply) => {
    const { token } = parseOrThrow(unsubscribeQuerySchema, req.query ?? {});
    const res = await unsubscribePropertyAlert(token);
    return sendSuccess(reply, res, res.message);
  });
}
