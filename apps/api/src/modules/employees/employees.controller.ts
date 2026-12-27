import { z } from 'zod';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  createEmployeeSchema,
  employeeListQuerySchema,
  updateEmployeeSchema,
  updateEmployeeStatusSchema,
} from '@real-estate/validation';
import { CALL_CENTER_SYSTEM_ROLES } from '@real-estate/shared';
import { ForbiddenError, UnauthorizedError } from '../../core/errors/index.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { employeesService, type EmployeeActor, type EmployeesService } from './employees.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

function getActor(request: FastifyRequest): EmployeeActor {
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

export class EmployeesController {
  constructor(private readonly service: EmployeesService = employeesService) {}

  list = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(employeeListQuerySchema, request.query ?? {});
    const data = await this.service.list(actor.id, query);
    return sendSuccess(reply, data, 'Employees retrieved');
  };

  getById = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.getById(actor.id, id);
    return sendSuccess(reply, data, 'Employee details retrieved');
  };

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const rawRole = (request.body as Record<string, unknown> | null | undefined)?.role;
    if (
      typeof rawRole === 'string' &&
      CALL_CENTER_SYSTEM_ROLES.includes(rawRole as (typeof CALL_CENTER_SYSTEM_ROLES)[number])
    ) {
      throw new ForbiddenError(
        'Call Center roles are system roles managed exclusively by Super Admin',
      );
    }
    const input = parseOrThrow(createEmployeeSchema, request.body);
    const data = await this.service.create(actor, input);
    return sendCreated(reply, data, 'Employee created and invite sent');
  };

  update = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(updateEmployeeSchema, request.body);
    const data = await this.service.update(actor, id, input);
    return sendSuccess(reply, data, 'Employee updated');
  };

  updateStatus = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(updateEmployeeStatusSchema, request.body);
    const data = await this.service.updateStatus(actor, id, input);
    return sendSuccess(reply, data, 'Employee status updated');
  };

  softDelete = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.softDelete(actor, id);
    return sendSuccess(reply, data, 'Employee deleted');
  };

  resendInvite = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.resendInvite(actor, id);
    return sendSuccess(reply, data, 'Invite resent');
  };

  forceLogout = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const data = await this.service.forceLogout(actor, id);
    return sendSuccess(reply, data, 'Active sessions revoked');
  };

  exportExcel = async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = getActor(request);
    const query = parseOrThrow(employeeListQuerySchema, request.query ?? {});
    const { buffer, fileName } = await this.service.exportExcel(actor.id, query);
    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
    return reply.send(buffer);
  };
}

export const employeesController = new EmployeesController();
