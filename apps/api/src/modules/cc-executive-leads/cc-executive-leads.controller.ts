import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { ccExecutiveDashboardService } from '../cc-executive-dashboard/cc-executive-dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  cceEscalateSchema,
  cceLeadsIdParamSchema,
  cceLeadsListQuerySchema,
  cceLogCallSchema,
  cceScheduleFollowupSchema,
  cceScheduleSiteVisitSchema,
  cceStatusUpdateSchema,
  cceTransferToBuilderSchema,
  cceTransferToSalesSchema,
} from './cc-executive-leads.schema.js';
import { ccExecutiveLeadsService } from './cc-executive-leads.service.js';

async function getScope(request: FastifyRequest) {
  if (!request.authUser?.sub || !request.authUser?.role) {
    throw new UnauthorizedError('Authentication required');
  }
  return ccExecutiveDashboardService.resolveScope({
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

export const ccExecutiveLeadsController = {
  async list(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(cceLeadsListQuerySchema, request.query ?? {});
    return sendSuccess(reply, await ccExecutiveLeadsService.listLeads(scope, query), 'My leads retrieved');
  },
  async pool(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(cceLeadsListQuerySchema, request.query ?? {});
    return sendSuccess(reply, await ccExecutiveLeadsService.listPoolLeads(scope, query), 'Lead pool retrieved');
  },
  async claim(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    const res = await ccExecutiveLeadsService.claimLead(id, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async filters(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(reply, await ccExecutiveLeadsService.getFilters(scope), 'Lead filters retrieved');
  },
  async exportExcel(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(cceLeadsListQuerySchema, request.query ?? {});
    const exp = await ccExecutiveLeadsService.exportLeadsExcel(scope, query, getMeta(request));
    return reply
      .header('Content-Type', exp.contentType)
      .header('Content-Disposition', `attachment; filename="${exp.fileName}"`)
      .send(exp.buffer);
  },
  async detail(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    return sendSuccess(reply, await ccExecutiveLeadsService.getLeadDetail(id, scope), 'Lead detail retrieved');
  },
  async logCall(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    const body = parseOrThrow(cceLogCallSchema, request.body ?? {});
    const res = await ccExecutiveLeadsService.logCall(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async updateStatus(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    const body = parseOrThrow(cceStatusUpdateSchema, request.body ?? {});
    const res = await ccExecutiveLeadsService.updateStatus(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async scheduleFollowup(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    const body = parseOrThrow(cceScheduleFollowupSchema, request.body ?? {});
    const res = await ccExecutiveLeadsService.scheduleFollowup(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async escalate(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    const body = parseOrThrow(cceEscalateSchema, request.body ?? {});
    const res = await ccExecutiveLeadsService.escalateLead(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async calls(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    return sendSuccess(reply, await ccExecutiveLeadsService.getLeadCalls(id, scope), 'Call history retrieved');
  },
  async followups(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    return sendSuccess(reply, await ccExecutiveLeadsService.getLeadFollowups(id, scope), 'Follow-up history retrieved');
  },
  async siteVisits(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    return sendSuccess(reply, await ccExecutiveLeadsService.getLeadSiteVisits(id, scope), 'Site visits retrieved');
  },
  async scheduleSiteVisit(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    const body = parseOrThrow(cceScheduleSiteVisitSchema, request.body ?? {});
    const res = await ccExecutiveLeadsService.scheduleSiteVisit(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async timeline(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    return sendSuccess(reply, await ccExecutiveLeadsService.getLeadTimeline(id, scope), 'Timeline retrieved');
  },
  async salesExecutives(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    return sendSuccess(
      reply,
      await ccExecutiveLeadsService.listSalesExecutivesForLead(id, scope),
      'Sales executives retrieved',
    );
  },
  async transferToSales(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    const body = parseOrThrow(cceTransferToSalesSchema, request.body ?? {});
    const res = await ccExecutiveLeadsService.transferToSales(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async transferToBuilder(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(cceLeadsIdParamSchema, request.params);
    const body = parseOrThrow(cceTransferToBuilderSchema, request.body ?? {});
    const res = await ccExecutiveLeadsService.transferToBuilder(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
};
