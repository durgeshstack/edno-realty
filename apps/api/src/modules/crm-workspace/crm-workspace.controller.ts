import type { FastifyReply, FastifyRequest } from 'fastify';
import { UnauthorizedError } from '../../core/errors/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  crmAssignSchema,
  crmCommunicationSchema,
  crmCreateBookingSchema,
  crmHandoffSchema,
  crmIdParamSchema,
  crmLeadStatusSchema,
  crmManagerFiltersSchema,
  crmSiteVisitStatusSchema,
  crmTeamQuerySchema,
  crmVerifyBookingSchema,
} from './crm-workspace.schema.js';
import { crmWorkspaceService } from './crm-workspace.service.js';

async function getActor(request: FastifyRequest) {
  const userId = Number(request.authUser?.sub);
  const role = request.authUser?.role;
  if (!userId || !role) {
    throw new UnauthorizedError('Authentication required');
  }
  return crmWorkspaceService.resolveActorContext({
    userId,
    role,
    ipAddress: request.ip,
    userAgent: request.headers['user-agent'] ?? null,
  });
}

export const crmWorkspaceController = {
  async me(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    return sendSuccess(reply, await crmWorkspaceService.getMe(actor), 'CRM profile loaded');
  },

  async team(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    const query = parseOrThrow(crmTeamQuerySchema, request.query);
    return sendSuccess(reply, await crmWorkspaceService.listTeam(actor, query.queue), 'CRM team loaded');
  },

  async callCenterWorkspace(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    return sendSuccess(
      reply,
      await crmWorkspaceService.getCallCenterWorkspace(actor),
      'Call center workspace loaded',
    );
  },

  async callCenterManagerDashboard(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    return sendSuccess(
      reply,
      await crmWorkspaceService.getCallCenterManagerDashboard(actor),
      'Call center manager dashboard loaded',
    );
  },

  async salesWorkspace(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    return sendSuccess(reply, await crmWorkspaceService.getSalesWorkspace(actor), 'Sales workspace loaded');
  },

  async salesManagerDashboard(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    const filters = parseOrThrow(crmManagerFiltersSchema, request.query);
    return sendSuccess(
      reply,
      await crmWorkspaceService.getSalesManagerDashboard(actor, filters),
      'Sales manager dashboard loaded',
    );
  },

  async changeLeadStatus(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    const { id } = parseOrThrow(crmIdParamSchema, request.params);
    const input = parseOrThrow(crmLeadStatusSchema, request.body);
    return sendSuccess(
      reply,
      await crmWorkspaceService.changeLeadStatus(id, input, actor),
      'Lead status updated',
    );
  },

  async logCommunication(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    const { id } = parseOrThrow(crmIdParamSchema, request.params);
    const input = parseOrThrow(crmCommunicationSchema, request.body);
    return sendCreated(
      reply,
      await crmWorkspaceService.logLeadCommunication(id, input, actor),
      'Interaction logged',
    );
  },

  async handoff(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    const { id } = parseOrThrow(crmIdParamSchema, request.params);
    const input = parseOrThrow(crmHandoffSchema, request.body);
    return sendSuccess(
      reply,
      await crmWorkspaceService.handoffToSales(id, input, actor),
      'Lead qualified and handed off to Sales',
    );
  },

  async assign(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    const { id } = parseOrThrow(crmIdParamSchema, request.params);
    const input = parseOrThrow(crmAssignSchema, request.body);
    return sendSuccess(reply, await crmWorkspaceService.assignLead(id, input, actor), 'Lead routed');
  },

  async updateSiteVisitStatus(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    const { id } = parseOrThrow(crmIdParamSchema, request.params);
    const input = parseOrThrow(crmSiteVisitStatusSchema, request.body);
    return sendSuccess(
      reply,
      await crmWorkspaceService.updateSiteVisitStatus(id, input, actor),
      'Site visit status updated',
    );
  },

  async createBooking(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    const input = parseOrThrow(crmCreateBookingSchema, request.body);
    return sendCreated(
      reply,
      await crmWorkspaceService.createBookingEntry(input, actor),
      'Offline booking entry created',
    );
  },

  async crmVerifyBooking(request: FastifyRequest, reply: FastifyReply) {
    const actor = await getActor(request);
    const { id } = parseOrThrow(crmIdParamSchema, request.params);
    const input = parseOrThrow(crmVerifyBookingSchema, request.body ?? {});
    return sendSuccess(
      reply,
      await crmWorkspaceService.crmVerifyBooking(id, input, actor),
      'Booking CRM verification recorded',
    );
  },
};
