import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendCreated, sendPaginated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  assignCityAdminSchema,
  bulkCreateCitiesSchema,
  cityIdParamSchema,
  createCitySchema,
  listCitiesQuerySchema,
  updateCitySchema,
} from './cities.schema.js';
import { citiesService, type CitiesService, type RequestActorMeta } from './cities.service.js';

function getActor(request: FastifyRequest): RequestActorMeta {
  return {
    userId: request.authUser ? Number(request.authUser.sub) || null : null,
    ipAddress: request.ip,
    userAgent: request.headers['user-agent'],
  };
}

export class CitiesController {
  constructor(private readonly service: CitiesService = citiesService) {}

  listStates = async (_request: FastifyRequest, reply: FastifyReply) => {
    const states = await this.service.listStates();
    return sendSuccess(reply, states, 'States retrieved');
  };

  listAdmins = async (_request: FastifyRequest, reply: FastifyReply) => {
    const admins = await this.service.listCityAdmins();
    return sendSuccess(reply, admins, 'City admins retrieved');
  };

  listCities = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(listCitiesQuerySchema, request.query ?? {});
    const result = await this.service.listCities(query);
    return sendPaginated(
      reply,
      result.items,
      { page: query.page, limit: query.limit, total: result.total },
      'Cities retrieved',
    );
  };

  getCity = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(cityIdParamSchema, request.params);
    const detail = await this.service.getCityDetail(id);
    return sendSuccess(reply, detail, 'City details retrieved');
  };

  createCity = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createCitySchema, request.body);
    const city = await this.service.createCity(input, getActor(request));
    return sendCreated(reply, city, 'City created successfully');
  };

  updateCity = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(cityIdParamSchema, request.params);
    const input = parseOrThrow(updateCitySchema, request.body);
    const city = await this.service.updateCity(id, input, getActor(request));
    return sendSuccess(reply, city, 'City updated successfully');
  };

  deleteCity = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(cityIdParamSchema, request.params);
    const city = await this.service.softDeleteCity(id, getActor(request));
    return sendSuccess(reply, city, 'City deleted successfully');
  };

  restoreCity = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(cityIdParamSchema, request.params);
    const city = await this.service.restoreCity(id, getActor(request));
    return sendSuccess(reply, city, 'City restored successfully');
  };

  assignAdmin = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(cityIdParamSchema, request.params);
    const { city_admin_id } = parseOrThrow(assignCityAdminSchema, request.body);
    const city = await this.service.assignAdmin(id, city_admin_id, getActor(request));
    return sendSuccess(reply, city, 'City admin assigned successfully');
  };

  unassignAdmin = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(cityIdParamSchema, request.params);
    const city = await this.service.unassignAdmin(id, getActor(request));
    return sendSuccess(reply, city, 'City admin unassigned successfully');
  };

  bulkCreate = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(bulkCreateCitiesSchema, request.body);
    const result = await this.service.bulkCreate(input, getActor(request));
    return sendCreated(reply, result, 'Bulk cities processed');
  };
}

export const citiesController = new CitiesController();
