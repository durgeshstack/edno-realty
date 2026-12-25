import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { validateCcmDateRange } from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  seCompleteSiteVisitSchema,
  seDateRangeQuerySchema,
  seSiteVisitIdParamSchema,
} from './sales-executive-dashboard.schema.js';
import { salesExecutiveDashboardService } from './sales-executive-dashboard.service.js';

async function getScope(request: FastifyRequest) {
  if (!request.authUser?.sub || !request.authUser?.role) {
    throw new UnauthorizedError('Authentication required');
  }
  return salesExecutiveDashboardService.resolveScope({
    sub: request.authUser.sub,
    role: request.authUser.role,
  });
}

export const salesExecutiveDashboardController = {
  async summary(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seDateRangeQuerySchema, request.query ?? {});
    const { from, to } = validateCcmDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await salesExecutiveDashboardService.getSummary(scope, from, to, Boolean(q.bypass_cache)),
      'Dashboard summary retrieved',
    );
  },
  async todaySiteVisits(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await salesExecutiveDashboardService.getTodaySiteVisits(scope, Boolean(q.bypass_cache)),
      "Today's site visits retrieved",
    );
  },
  async upcomingSiteVisits(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await salesExecutiveDashboardService.getUpcomingSiteVisits(scope, Boolean(q.bypass_cache)),
      'Upcoming site visits retrieved',
    );
  },
  async newLeads(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await salesExecutiveDashboardService.getNewLeads(scope, Boolean(q.bypass_cache)),
      'New assigned leads retrieved',
    );
  },
  async bookingsInProgress(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await salesExecutiveDashboardService.getBookingsInProgress(scope, Boolean(q.bypass_cache)),
      'Bookings in progress retrieved',
    );
  },
  async statusBreakdown(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await salesExecutiveDashboardService.getStatusBreakdown(scope, Boolean(q.bypass_cache)),
      'Lead status breakdown retrieved',
    );
  },
  async performance(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seDateRangeQuerySchema, request.query ?? {});
    const { from, to } = validateCcmDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await salesExecutiveDashboardService.getPerformance(scope, from, to, Boolean(q.bypass_cache)),
      'Performance metrics retrieved',
    );
  },
  async activityFeed(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await salesExecutiveDashboardService.getActivityFeed(scope, Boolean(q.bypass_cache)),
      'Activity feed retrieved',
    );
  },
  async completeSiteVisit(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seSiteVisitIdParamSchema, request.params);
    const body = parseOrThrow(seCompleteSiteVisitSchema, request.body ?? {});
    const res = await salesExecutiveDashboardService.completeSiteVisit(scope, id, body, {
      ipAddress: request.ip ?? null,
      userAgent: request.headers['user-agent'] ?? null,
    });
    return sendSuccess(reply, res, res.message);
  },
};
