import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { ccManagerDashboardService } from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  ccmExecutiveCallsQuerySchema,
  ccmExecutiveFollowupsQuerySchema,
  ccmExecutiveIdParamSchema,
  ccmReassignAllLeadsSchema,
  ccmTeamDropdownQuerySchema,
  ccmTeamListQuerySchema,
  ccmTeamPeriodQuerySchema,
} from './cc-manager-team.schema.js';
import { ccManagerTeamService } from './cc-manager-team.service.js';

async function getScope(request: FastifyRequest) {
  if (!request.authUser?.sub || !request.authUser?.role) {
    throw new UnauthorizedError('Authentication required');
  }
  return ccManagerDashboardService.resolveScope({
    sub: request.authUser.sub,
    role: request.authUser.role,
  });
}

function getMeta(request: FastifyRequest) {
  return {
    ipAddress: request.ip ?? null,
    userAgent: request.headers['user-agent'] ?? null,
  };
}

export const ccManagerTeamController = {
  async list(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(ccmTeamListQuerySchema, request.query ?? {});
    return sendSuccess(reply, await ccManagerTeamService.listTeam(scope, query), 'Team list retrieved');
  },

  async summary(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(ccmTeamPeriodQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccManagerTeamService.getSummary(scope, q.from, q.to),
      'Team summary retrieved',
    );
  },

  async filters(_request: FastifyRequest, reply: FastifyReply) {
    return sendSuccess(reply, ccManagerTeamService.getFilters(), 'Team filters retrieved');
  },

  async executivesDropdown(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(ccmTeamDropdownQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccManagerTeamService.getExecutivesDropdown(scope, q.exclude_id),
      'Executives dropdown retrieved',
    );
  },

  async exportExcel(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(ccmTeamListQuerySchema, request.query ?? {});
    const exp = await ccManagerTeamService.exportTeamExcel(scope, query, getMeta(request));
    return reply
      .header('Content-Type', exp.contentType)
      .header('Content-Disposition', `attachment; filename="${exp.fileName}"`)
      .send(exp.buffer);
  },

  async detail(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { executiveId } = parseOrThrow(ccmExecutiveIdParamSchema, request.params);
    return sendSuccess(
      reply,
      await ccManagerTeamService.getExecutiveDetail(executiveId, scope),
      'Executive detail retrieved',
    );
  },

  async performance(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { executiveId } = parseOrThrow(ccmExecutiveIdParamSchema, request.params);
    const q = parseOrThrow(ccmTeamPeriodQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccManagerTeamService.getExecutivePerformance(executiveId, scope, q.from, q.to),
      'Executive performance retrieved',
    );
  },

  async activity(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { executiveId } = parseOrThrow(ccmExecutiveIdParamSchema, request.params);
    return sendSuccess(
      reply,
      await ccManagerTeamService.getExecutiveActivity(executiveId, scope),
      'Executive activity retrieved',
    );
  },

  async calls(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { executiveId } = parseOrThrow(ccmExecutiveIdParamSchema, request.params);
    const query = parseOrThrow(ccmExecutiveCallsQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccManagerTeamService.getExecutiveCalls(executiveId, scope, query),
      'Executive calls retrieved',
    );
  },

  async followups(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { executiveId } = parseOrThrow(ccmExecutiveIdParamSchema, request.params);
    const query = parseOrThrow(ccmExecutiveFollowupsQuerySchema, request.query ?? {});
    return sendSuccess(
      reply,
      await ccManagerTeamService.getExecutiveFollowups(executiveId, scope, query),
      'Executive follow-ups retrieved',
    );
  },

  async reassignAllLeads(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { executiveId } = parseOrThrow(ccmExecutiveIdParamSchema, request.params);
    const body = parseOrThrow(ccmReassignAllLeadsSchema, request.body ?? {});
    const res = await ccManagerTeamService.reassignAllLeads(executiveId, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
};
