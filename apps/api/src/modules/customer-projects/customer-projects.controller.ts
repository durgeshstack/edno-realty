import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  projectDetailQuerySchema,
  projectIdOrSlugParamSchema,
  projectIdParamSchema,
  projectSimilarQuerySchema,
  projectUnitsQuerySchema,
} from './customer-projects.schema.js';
import {
  getCustomerProjectDetail,
  getCustomerProjectMap,
  getCustomerProjectMedia,
  getCustomerProjectUnits,
  getCustomerSimilarProjects,
} from './customer-projects.service.js';

export async function getProjectDetailHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { idOrSlug } = parseOrThrow(projectIdOrSlugParamSchema, request.params);
  const query = parseOrThrow(projectDetailQuerySchema, request.query);
  const data = await getCustomerProjectDetail(idOrSlug, query);
  return sendSuccess(reply, data, 'Project detail retrieved');
}

export async function getProjectUnitsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(projectIdParamSchema, request.params);
  const query = parseOrThrow(projectUnitsQuerySchema, request.query);
  const data = await getCustomerProjectUnits(id, query);
  return sendSuccess(reply, data, 'Available units retrieved');
}

export async function getProjectMediaHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(projectIdParamSchema, request.params);
  const data = await getCustomerProjectMedia(id);
  return sendSuccess(reply, data, 'Project media retrieved');
}

export async function getSimilarProjectsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(projectIdParamSchema, request.params);
  const { limit } = parseOrThrow(projectSimilarQuerySchema, request.query);
  const data = await getCustomerSimilarProjects(id, limit);
  return sendSuccess(reply, data, 'Similar projects retrieved');
}

export async function getProjectMapHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(projectIdParamSchema, request.params);
  const data = await getCustomerProjectMap(id);
  return sendSuccess(reply, data, 'Project map metadata retrieved');
}
