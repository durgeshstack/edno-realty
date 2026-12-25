import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { validateCcmDateRange } from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  cceDateRangeQuerySchema,
  cceLeadIdParamSchema,
  cceQuickCallSchema,
} from './cc-executive-dashboard.schema.js';
import { ccExecutiveDashboardService } from './cc-executive-dashboard.service.js';

async function getScope(request: FastifyRequest) {
  if (!request.authUser?.sub || !request.authUser?.role) {
    throw new UnauthorizedError('Authentication required');
  }
  return ccExecutiveDashboardService.resolveScope({
    sub: request.authUser.sub,
    role: request.authUser.role,
  });
}

export const ccExecutiveDashboardController = {
  async summary(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(cceDateRangeQuerySchema, request.query ?? {});
    const { from, to } = validateCcmDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await ccExecutiveDashboardService.getSummary(scope, from, to, q.bypass_cache),
      'Executive dashboard summary retrieved',
    );
  },

  async todayFollowups(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(cceDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccExecutiveDashboardService.getTodayFollowups(scope, q.bypass_cache),
      'Today follow-ups retrieved',
    );
  },

  async newLeads(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(cceDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccExecutiveDashboardService.getNewLeads(scope, q.bypass_cache),
      'New leads retrieved',
    );
  },

  async statusBreakdown(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(cceDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccExecutiveDashboardService.getStatusBreakdown(scope, q.bypass_cache),
      'Status breakdown retrieved',
    );
  },

  async slaMonitor(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(cceDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccExecutiveDashboardService.getSlaMonitor(scope, q.bypass_cache),
      'SLA monitor retrieved',
    );
  },

  async performance(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(cceDateRangeQuerySchema, request.query ?? {});
    const { from, to } = validateCcmDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await ccExecutiveDashboardService.getPerformance(scope, from, to, q.bypass_cache),
      'Executive performance retrieved',
    );
  },

  async activityFeed(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(cceDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccExecutiveDashboardService.getActivityFeed(scope, q.bypass_cache),
      'Executive activity feed retrieved',
    );
  },

  async quickCall(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadIdParamSchema, request.params);
    const body = parseOrThrow(cceQuickCallSchema, request.body ?? {});
    const res = await ccExecutiveDashboardService.logQuickCall(id, body, scope, {
      ipAddress: request.ip ?? null,
      userAgent: request.headers['user-agent'] ?? null,
    });
    return sendSuccess(reply, res, res.message);
  },
};
