import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  ccmDateRangeQuerySchema,
  ccmLeadIdParamSchema,
  ccmQuickAssignSchema,
} from './cc-manager-dashboard.schema.js';
import {
  ccManagerDashboardService,
  validateCcmDateRange,
} from './cc-manager-dashboard.service.js';

async function getScope(request: FastifyRequest) {
  if (!request.authUser?.sub || !request.authUser?.role) {
    throw new UnauthorizedError('Authentication required');
  }
  return ccManagerDashboardService.resolveScope({
    sub: request.authUser.sub,
    role: request.authUser.role,
  });
}

export const ccManagerDashboardController = {
  async summary(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(ccmDateRangeQuerySchema, request.query ?? {});
    const { from, to } = validateCcmDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await ccManagerDashboardService.getSummary(scope, from, to, q.bypass_cache),
      'Call center manager dashboard summary retrieved',
    );
  },

  async leadQueue(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(ccmDateRangeQuerySchema, request.query ?? {});
    const { from, to } = validateCcmDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await ccManagerDashboardService.getLeadQueue(scope, from, to, q.bypass_cache),
      'Call center manager lead queue retrieved',
    );
  },

  async teamPerformance(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(ccmDateRangeQuerySchema, request.query ?? {});
    const { from, to } = validateCcmDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await ccManagerDashboardService.getTeamPerformance(scope, from, to, q.bypass_cache),
      'Call center team performance retrieved',
    );
  },

  async teamCapacity(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(ccmDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccManagerDashboardService.getTeamCapacity(scope, q.bypass_cache),
      'Call center team capacity retrieved',
    );
  },

  async topPerformers(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(ccmDateRangeQuerySchema, request.query ?? {});
    const { from, to } = validateCcmDateRange(q.from, q.to);
    return sendSuccess(
      reply,
      await ccManagerDashboardService.getTopPerformers(scope, from, to, q.bypass_cache),
      'Top performers retrieved',
    );
  },

  async followupStatus(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(ccmDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccManagerDashboardService.getFollowupStatus(scope, q.bypass_cache),
      'Follow-up status retrieved',
    );
  },

  async activityFeed(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(ccmDateRangeQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccManagerDashboardService.getActivityFeed(scope, q.bypass_cache),
      'Team activity feed retrieved',
    );
  },

  async quickAssign(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadIdParamSchema, request.params);
    const input = parseOrThrow(ccmQuickAssignSchema, request.body ?? {});
    const result = await ccManagerDashboardService.quickAssignLead(id, input, scope, {
      ipAddress: request.ip ?? null,
      userAgent: request.headers['user-agent'] ?? null,
    });
    const verb = result.action === 'reassign' ? 'reassigned' : 'assigned';
    return sendSuccess(reply, result, `Lead ${verb} to ${result.assigned_to.name}`);
  },
};
