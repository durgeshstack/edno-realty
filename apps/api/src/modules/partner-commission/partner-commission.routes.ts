import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { resolvePartnerScope } from '../partner-dashboard/partner-dashboard.service.js';
import {
  getPartnerCommissionByBookingId,
  getPartnerCommissionDetail,
  getPartnerCommissionFilters,
  getPartnerCommissionSummary,
  listPartnerCampaignBonuses,
  listPartnerCommissionLedger,
  listPartnerCommissionsByBooking,
  listPartnerQuarterlyTrueUps,
} from './partner-commission.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
const bookingIdParamSchema = z.object({ bookingId: z.coerce.number().int().positive() });

const byBookingQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.string().trim().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_by: z.enum(['calculated_at', 'total_amount']).default('calculated_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

const ledgerQuerySchema = z.object({
  search: z.string().trim().optional(),
  entry_type: z.string().trim().optional(),
  booking_id: z.coerce.number().int().positive().optional(),
  period_year: z.coerce.number().int().min(2000).max(2100).optional(),
  period_quarter: z.coerce.number().int().min(1).max(4).optional(),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_by: z.enum(['entry_date', 'amount']).default('entry_date'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

const trueUpsQuerySchema = z.object({
  period_year: z.coerce.number().int().min(2000).max(2100).optional(),
  period_quarter: z.coerce.number().int().min(1).max(4).optional(),
  status: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

const campaignsQuerySchema = z.object({
  campaign_id: z.coerce.number().int().positive().optional(),
  status: z.string().trim().optional(),
});

export async function partnerCommissionRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('partner')];

  app.get('/summary', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerCommissionSummary(scope), 'Partner commission summary retrieved');
  });

  app.get('/by-booking', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(byBookingQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerCommissionsByBooking(scope, q), 'Partner commissions retrieved');
  });

  app.get('/by-booking/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { id } = parseOrThrow(idParamSchema, request.params);
    return sendSuccess(reply, await getPartnerCommissionDetail(scope, id), 'Partner commission detail retrieved');
  });

  app.get('/ledger', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(ledgerQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerCommissionLedger(scope, q), 'Partner commission ledger retrieved');
  });

  app.get('/true-ups', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(trueUpsQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerQuarterlyTrueUps(scope, q), 'Partner quarterly true-ups retrieved');
  });

  app.get('/campaigns', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const q = parseOrThrow(campaignsQuerySchema, request.query ?? {});
    return sendSuccess(reply, await listPartnerCampaignBonuses(scope, q), 'Partner campaign bonuses retrieved');
  });

  app.get('/filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    return sendSuccess(reply, await getPartnerCommissionFilters(scope), 'Partner commission filters retrieved');
  });

  app.get('/booking/:bookingId', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolvePartnerScope(request.authUser!);
    const { bookingId } = parseOrThrow(bookingIdParamSchema, request.params);
    return sendSuccess(reply, await getPartnerCommissionByBookingId(scope, bookingId), 'Partner booking commission retrieved');
  });
}
