import { z } from 'zod';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  customerListQuerySchema,
  customerTimelineQuerySchema,
  updateCustomerSchema,
} from '@real-estate/validation';
import { UnauthorizedError } from '../../core/errors/index.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { customersService, type CustomersService } from './customers.service.js';
import type { CustomerActor } from './customers.types.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

function getActor(request: FastifyRequest): CustomerActor {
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

export class CustomersController {
  constructor(private readonly service: CustomersService = customersService) {}

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(customerListQuerySchema, request.query ?? {});
    const data = await this.service.list(actor.id, query);
    return sendSuccess(reply, data, 'Customers retrieved');
  };

  stats = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const data = await this.service.getStats(actor.id);
    return sendSuccess(reply, data, 'Customer stats retrieved');
  };

  exportExcel = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(customerListQuerySchema, request.query ?? {});
    const { buffer, fileName } = await this.service.exportExcel(actor, query);
    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
    return reply.send(buffer);
  };

  getById = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getById(actor.id, id);
    return sendSuccess(reply, data, 'Customer details retrieved');
  };

  update = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const rawBody =
      request.body && typeof request.body === 'object'
        ? (request.body as Record<string, unknown>)
        : undefined;
    const input = parseOrThrow(updateCustomerSchema, request.body);
    const data = await this.service.update(actor, id, input, rawBody);
    return sendSuccess(reply, data, data.message);
  };

  timeline = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const query = parseOrThrow(customerTimelineQuerySchema, request.query ?? {});
    const data = await this.service.getTimeline(actor.id, id, query);
    return sendSuccess(reply, data, 'Customer timeline retrieved');
  };

  leads = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getLeads(actor.id, id);
    return sendSuccess(reply, data, 'Customer leads retrieved');
  };

  bookings = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getBookings(actor.id, id);
    return sendSuccess(reply, data, 'Customer bookings retrieved');
  };

  communications = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getCommunications(actor.id, id);
    return sendSuccess(reply, data, 'Customer communications retrieved');
  };

  editHistory = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getEditHistory(actor.id, id);
    return sendSuccess(reply, data, 'Customer edit history retrieved');
  };
}

export const customersController = new CustomersController();
