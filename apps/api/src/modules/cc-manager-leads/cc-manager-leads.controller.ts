import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { ccManagerDashboardService } from '../cc-manager-dashboard/cc-manager-dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  ccmLeadAssignSchema,
  ccmLeadBulkAssignSchema,
  ccmLeadEscalateSchema,
  ccmLeadReassignSchema,
  ccmLeadsIdParamSchema,
  ccmLeadsListQuerySchema,
  ccmLeadStatusOverrideSchema,
  ccmLeadTransferToSalesSchema,
} from './cc-manager-leads.schema.js';
import { ccManagerLeadsService } from './cc-manager-leads.service.js';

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

export const ccManagerLeadsController = {
  async list(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(ccmLeadsListQuerySchema, request.query ?? {});
    const data = await ccManagerLeadsService.listLeads(scope, query);
    return sendSuccess(reply, data, 'Call center leads retrieved');
  },

  async filters(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(reply, await ccManagerLeadsService.getFilterOptions(scope), 'Lead filters retrieved');
  },

  async teamExecutives(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(
      reply,
      await ccManagerLeadsService.getTeamExecutives(scope),
      'Team executives retrieved',
    );
  },

  async exportExcel(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(ccmLeadsListQuerySchema, request.query ?? {});
    const exp = await ccManagerLeadsService.exportLeadsExcel(scope, query, getMeta(request));
    return reply
      .header('Content-Type', exp.contentType)
      .header('Content-Disposition', `attachment; filename="${exp.fileName}"`)
      .send(exp.buffer);
  },

  async detail(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    return sendSuccess(
      reply,
      await ccManagerLeadsService.getLeadDetail(id, scope),
      'Lead detail retrieved',
    );
  },

  async assign(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    const body = parseOrThrow(ccmLeadAssignSchema, request.body ?? {});
    const res = await ccManagerLeadsService.assignLead(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },

  async reassign(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    const body = parseOrThrow(ccmLeadReassignSchema, request.body ?? {});
    const res = await ccManagerLeadsService.reassignLead(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },

  async reassignCce(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    const raw = (request.body ?? {}) as Record<string, unknown>;
    const normalized = {
      assigned_to: raw.target_cce_id ?? raw.assigned_to,
      reason:
        typeof raw.reason === 'string' && raw.reason.trim().length >= 10
          ? raw.reason
          : 'Reassigned manually by Call Center Manager',
    };
    const body = parseOrThrow(ccmLeadReassignSchema, normalized);
    const res = await ccManagerLeadsService.reassignLead(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },

  async bulkAssign(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(ccmLeadBulkAssignSchema, request.body ?? {});
    const res = await ccManagerLeadsService.bulkAssign(body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },

  async overrideStatus(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    const body = parseOrThrow(ccmLeadStatusOverrideSchema, request.body ?? {});
    const res = await ccManagerLeadsService.overrideStatus(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },

  async transferToSales(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    const body = parseOrThrow(ccmLeadTransferToSalesSchema, request.body ?? {});
    const res = await ccManagerLeadsService.transferToSales(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },

  async escalate(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    const body = parseOrThrow(ccmLeadEscalateSchema, request.body ?? {});
    const res = await ccManagerLeadsService.escalateLead(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },

  async calls(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    return sendSuccess(reply, await ccManagerLeadsService.getLeadCalls(id, scope), 'Call history retrieved');
  },

  async followups(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    return sendSuccess(
      reply,
      await ccManagerLeadsService.getLeadFollowups(id, scope),
      'Follow-up history retrieved',
    );
  },

  async timeline(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(ccmLeadsIdParamSchema, request.params);
    return sendSuccess(
      reply,
      await ccManagerLeadsService.getLeadTimeline(id, scope),
      'Lead timeline retrieved',
    );
  },
};
