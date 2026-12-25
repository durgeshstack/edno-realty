import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { salesExecutiveDashboardService } from '../sales-executive-dashboard/sales-executive-dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  seSvCalendarQuerySchema,
  seSvCancelSchema,
  seSvCompleteSchema,
  seSvCreateSchema,
  seSvIdParamSchema,
  seSvLeadSearchQuerySchema,
  seSvListQuerySchema,
  seSvRescheduleSchema,
} from './sales-executive-site-visits.schema.js';
import { salesExecutiveSiteVisitsService } from './sales-executive-site-visits.service.js';

async function getScope(request: FastifyRequest) {
  if (!request.authUser?.sub || !request.authUser?.role) {
    throw new UnauthorizedError('Authentication required');
  }
  return salesExecutiveDashboardService.resolveScope({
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

export const salesExecutiveSiteVisitsController = {
  async list(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(seSvListQuerySchema, request.query ?? {});
    return sendSuccess(reply, await salesExecutiveSiteVisitsService.listSiteVisits(scope, query), 'Site visits retrieved');
  },
  async filters(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(reply, await salesExecutiveSiteVisitsService.getFilters(scope), 'Site visit filters retrieved');
  },
  async exportExcel(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(seSvListQuerySchema, request.query ?? {});
    const exp = await salesExecutiveSiteVisitsService.exportExcel(scope, query, getMeta(request));
    return reply
      .header('Content-Type', exp.contentType)
      .header('Content-Disposition', `attachment; filename="${exp.fileName}"`)
      .send(exp.buffer);
  },
  async calendar(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seSvCalendarQuerySchema, request.query ?? {});
    return sendSuccess(reply, await salesExecutiveSiteVisitsService.getCalendar(scope, q.month), 'Calendar retrieved');
  },
  async searchLeads(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const q = parseOrThrow(seSvLeadSearchQuerySchema, request.query ?? {});
    return sendSuccess(reply, await salesExecutiveSiteVisitsService.searchLeads(scope, q.q, q.limit), 'Leads retrieved');
  },
  async detail(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seSvIdParamSchema, request.params);
    return sendSuccess(reply, await salesExecutiveSiteVisitsService.getSiteVisitDetail(id, scope), 'Site visit retrieved');
  },
  async create(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const body = parseOrThrow(seSvCreateSchema, request.body ?? {});
    const res = await salesExecutiveSiteVisitsService.scheduleSiteVisit(body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message, 201);
  },
  async complete(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seSvIdParamSchema, request.params);
    const body = parseOrThrow(seSvCompleteSchema, request.body ?? {});
    const res = await salesExecutiveSiteVisitsService.completeSiteVisit(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async reschedule(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seSvIdParamSchema, request.params);
    const body = parseOrThrow(seSvRescheduleSchema, request.body ?? {});
    const res = await salesExecutiveSiteVisitsService.rescheduleSiteVisit(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async cancel(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seSvIdParamSchema, request.params);
    const body = parseOrThrow(seSvCancelSchema, request.body ?? {});
    const res = await salesExecutiveSiteVisitsService.cancelSiteVisit(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
};
