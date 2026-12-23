import { z } from 'zod';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  cancelSiteVisitSchema,
  reassignSiteVisitSchema,
  rescheduleSiteVisitSchema,
  siteVisitCalendarQuerySchema,
  siteVisitListQuerySchema,
} from '@real-estate/validation';
import { UnauthorizedError } from '../../core/errors/index.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { siteVisitsService, type SiteVisitsService } from './site-visits.service.js';
import type { SiteVisitActor } from './site-visits.types.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

function getActor(request: FastifyRequest): SiteVisitActor {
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

export class SiteVisitsController {
  constructor(private readonly service: SiteVisitsService = siteVisitsService) {}

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(siteVisitListQuerySchema, request.query ?? {});
    const data = await this.service.list(actor.id, query);
    return sendSuccess(reply, data, 'Site visits retrieved');
  };

  stats = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const data = await this.service.getStats(actor.id);
    return sendSuccess(reply, data, 'Site visit stats retrieved');
  };

  calendar = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(siteVisitCalendarQuerySchema, request.query ?? {});
    const data = await this.service.calendar(actor.id, query);
    return sendSuccess(reply, data, 'Site visit calendar retrieved');
  };

  exportExcel = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(siteVisitListQuerySchema, request.query ?? {});
    const { buffer, fileName } = await this.service.exportExcel(actor, query);
    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
    return reply.send(buffer);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getById(actor.id, id);
    return sendSuccess(reply, data, 'Site visit details retrieved');
  };

  cancel = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(cancelSiteVisitSchema, request.body);
    const data = await this.service.cancel(actor, id, input);
    return sendSuccess(reply, data, data.message);
  };

  reassign = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(reassignSiteVisitSchema, request.body);
    const data = await this.service.reassign(actor, id, input);
    return sendSuccess(reply, data, data.message);
  };

  reschedule = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(rescheduleSiteVisitSchema, request.body);
    const data = await this.service.reschedule(actor, id, input);
    return sendSuccess(reply, data, data.message);
  };

  history = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getHistory(actor.id, id);
    return sendSuccess(reply, data, 'Site visit history retrieved');
  };
}

export const siteVisitsController = new SiteVisitsController();
