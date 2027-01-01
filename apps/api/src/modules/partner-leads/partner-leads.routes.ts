import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolvePartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import {
  getPartnerLeadDetail,
  getPartnerLeadFilters,
  getPartnerLeadStats,
  getPartnerLeadTimeline,
  listPartnerLeads,
  listPartnerLeadSiteVisits,
  schedulePartnerLeadSiteVisit,
  submitPartnerLead,
} from './partner-leads.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const scheduleSiteVisitSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  time: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm format'),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.string().trim().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_by: z.enum(['created_at', 'status']).default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

const submitLeadSchema = z.object({
  customer_name: z.string().trim().min(2, 'Customer name must be 2–100 characters').max(100),
  customer_mobile: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  customer_email: z
    .string()
    .trim()
    .email('Invalid email address')
    .optional()
    .or(z.literal(''))
    .nullable(),
  city_id: z.coerce.number().int().positive(),
  project_id: z.coerce.number().int().positive(),
  property_type: z.string().trim().max(50).optional().nullable(),
  budget_min: z.coerce.number().nonnegative().optional().nullable(),
  budget_max: z.coerce.number().nonnegative().optional().nullable(),
  preferred_location: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  consent_given: z.boolean(),
});

export async function partnerLeadsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('partner')];

  app.get('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(listQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerLeads(scope, q), 'Partner leads retrieved');
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const input = parseOrThrow(submitLeadSchema, request.body);
    const result = await submitPartnerLead(scope, input, request.ip);
    return sendCreated(reply, result, result.message);
  });

  app.get('/filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerLeadFilters(scope), 'Partner lead filters retrieved');
  });

  app.get('/stats', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerLeadStats(scope), 'Partner lead stats retrieved');
  });

  app.get('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getPartnerLeadDetail(scope, id), 'Partner lead detail retrieved');
  });

  app.get('/:id/timeline', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getPartnerLeadTimeline(scope, id), 'Partner lead timeline retrieved');
  });

  app.get('/:id/site-visits', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await listPartnerLeadSiteVisits(scope, id), 'Partner lead site visits retrieved');
  });

  app.post('/:id/site-visits', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(scheduleSiteVisitSchema, request.body ?? {});
    const res = await schedulePartnerLeadSiteVisit(scope, id, input, {
      ipAddress: request.ip ?? null,
      userAgent: request.headers['user-agent'] ?? null,
    });
    return sendCreated(reply, res, res.message);
  });
}
