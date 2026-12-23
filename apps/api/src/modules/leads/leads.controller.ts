import { z } from 'zod';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  assignLeadSchema,
  changeLeadStatusSchema,
  leadDuplicateQueueQuerySchema,
  leadListQuerySchema,
  leadTimelineQuerySchema,
  resolveLeadDuplicateSchema,
  transferLeadSchema,
} from '@real-estate/validation';
import { UnauthorizedError } from '../../core/errors/index.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { leadsService, type LeadsService } from './leads.service.js';
import type { LeadActor } from './leads.types.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

function getActor(request: FastifyRequest): LeadActor {
  const id = Number(request.authUser?.sub);
  if (!Number.isInteger(id) || id <= 0) {
    throw new UnauthorizedError('Valid user identity required');
  }
  return {
    id,
    ip: request.ip,
    userAgent: request.headers['user-agent'] ?? null,
  };
}

export class LeadsController {
  constructor(private readonly service: LeadsService = leadsService) {}

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(leadListQuerySchema, request.query ?? {});
    const data = await this.service.list(actor.id, query);
    return sendSuccess(reply, data, 'Leads retrieved');
  };

  stats = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const data = await this.service.getStats(actor.id);
    return sendSuccess(reply, data, 'Lead stats retrieved');
  };

  exportExcel = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(leadListQuerySchema, request.query ?? {});
    const { buffer, fileName } = await this.service.exportExcel(actor, query);
    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
    return reply.send(buffer);
  };

  duplicateQueue = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(leadDuplicateQueueQuerySchema, request.query ?? {});
    const data = await this.service.listDuplicateQueue(actor.id, query);
    return sendSuccess(reply, data, 'Duplicate queue retrieved');
  };

  resolveDuplicate = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(resolveLeadDuplicateSchema, request.body);
    const data = await this.service.resolveDuplicate(actor, id, input);
    return sendSuccess(reply, data, 'Duplicate resolved');
  };

  getById = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getById(actor.id, id);
    return sendSuccess(reply, data, 'Lead details retrieved');
  };

  assign = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(assignLeadSchema, request.body);
    const data = await this.service.assign(actor, id, input);
    return sendSuccess(reply, data, data.message);
  };

  changeStatus = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(changeLeadStatusSchema, request.body);
    const data = await this.service.changeStatus(actor, id, input);
    return sendSuccess(reply, data, 'Lead status updated');
  };

  transfer = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(transferLeadSchema, request.body);
    const data = await this.service.transfer(actor, id, input);
    return sendSuccess(reply, data, 'Lead transferred');
  };

  timeline = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const query = parseOrThrow(leadTimelineQuerySchema, request.query ?? {});
    const data = await this.service.getTimeline(actor.id, id, query);
    return sendSuccess(reply, data, 'Lead timeline retrieved');
  };

  siteVisits = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getSiteVisits(actor.id, id);
    return sendSuccess(reply, data, 'Lead site visits retrieved');
  };

  communications = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getCommunications(actor.id, id);
    return sendSuccess(reply, data, 'Lead communications retrieved');
  };
}

export const leadsController = new LeadsController();
