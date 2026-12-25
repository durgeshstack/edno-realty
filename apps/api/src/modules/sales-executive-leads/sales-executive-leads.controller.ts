import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { salesExecutiveDashboardService } from '../sales-executive-dashboard/sales-executive-dashboard.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  seCompleteSiteVisitDetailSchema,
  seCreateBookingSchema,
  seEditBookingSchema,
  seEscalateSchema,
  seIdParamSchema,
  seLeadBookingParamSchema,
  seLeadsListQuerySchema,
  seLeadSvParamSchema,
  seLogCallSchema,
  seRescheduleSiteVisitSchema,
  seScheduleFollowupSchema,
  seScheduleSiteVisitSchema,
  seStatusUpdateSchema,
} from './sales-executive-leads.schema.js';
import { salesExecutiveLeadsService } from './sales-executive-leads.service.js';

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

export const salesExecutiveLeadsController = {
  async list(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(seLeadsListQuerySchema, request.query ?? {});
    return sendSuccess(reply, await salesExecutiveLeadsService.listLeads(scope, query), 'My leads retrieved');
  },
  async filters(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    return sendSuccess(reply, await salesExecutiveLeadsService.getFilters(scope), 'Lead filters retrieved');
  },
  async exportExcel(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const query = parseOrThrow(seLeadsListQuerySchema, request.query ?? {});
    const exp = await salesExecutiveLeadsService.exportLeadsExcel(scope, query, getMeta(request));
    return reply
      .header('Content-Type', exp.contentType)
      .header('Content-Disposition', `attachment; filename="${exp.fileName}"`)
      .send(exp.buffer);
  },
  async availableUnits(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    return sendSuccess(reply, await salesExecutiveLeadsService.getAvailableUnits(id, scope), 'Available units retrieved');
  },
  async detail(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    return sendSuccess(reply, await salesExecutiveLeadsService.getLeadDetail(id, scope), 'Lead detail retrieved');
  },
  async logCall(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    const body = parseOrThrow(seLogCallSchema, request.body ?? {});
    const res = await salesExecutiveLeadsService.logCall(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async updateStatus(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    const body = parseOrThrow(seStatusUpdateSchema, request.body ?? {});
    const res = await salesExecutiveLeadsService.updateStatus(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async scheduleFollowup(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    const body = parseOrThrow(seScheduleFollowupSchema, request.body ?? {});
    const res = await salesExecutiveLeadsService.scheduleFollowup(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async scheduleSiteVisit(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    const body = parseOrThrow(seScheduleSiteVisitSchema, request.body ?? {});
    const res = await salesExecutiveLeadsService.scheduleSiteVisit(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async completeSiteVisit(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id, svId } = parseOrThrow(seLeadSvParamSchema, request.params);
    const body = parseOrThrow(seCompleteSiteVisitDetailSchema, request.body ?? {});
    const res = await salesExecutiveLeadsService.completeSiteVisit(id, svId, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async rescheduleSiteVisit(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id, svId } = parseOrThrow(seLeadSvParamSchema, request.params);
    const body = parseOrThrow(seRescheduleSiteVisitSchema, request.body ?? {});
    const res = await salesExecutiveLeadsService.rescheduleSiteVisit(id, svId, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async createBooking(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    const body = parseOrThrow(seCreateBookingSchema, request.body ?? {});
    const res = await salesExecutiveLeadsService.createBooking(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message, 201);
  },
  async editBooking(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id, bookingId } = parseOrThrow(seLeadBookingParamSchema, request.params);
    const body = parseOrThrow(seEditBookingSchema, request.body ?? {});
    const res = await salesExecutiveLeadsService.editBooking(id, bookingId, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async escalate(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    const body = parseOrThrow(seEscalateSchema, request.body ?? {});
    const res = await salesExecutiveLeadsService.escalateLead(id, body, scope, getMeta(request));
    return sendSuccess(reply, res, res.message);
  },
  async calls(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    return sendSuccess(reply, await salesExecutiveLeadsService.getLeadCalls(id, scope), 'Call history retrieved');
  },
  async followups(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    return sendSuccess(reply, await salesExecutiveLeadsService.getLeadFollowups(id, scope), 'Follow-up history retrieved');
  },
  async siteVisits(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    return sendSuccess(reply, await salesExecutiveLeadsService.getLeadSiteVisits(id, scope), 'Site visits retrieved');
  },
  async bookings(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    return sendSuccess(reply, await salesExecutiveLeadsService.getLeadBookings(id, scope), 'Bookings retrieved');
  },
  async timeline(request: FastifyRequest, reply: FastifyReply) {
    const scope = await getScope(request);
    const { id } = parseOrThrow(seIdParamSchema, request.params);
    return sendSuccess(reply, await salesExecutiveLeadsService.getLeadTimeline(id, scope), 'Timeline retrieved');
  },
};
