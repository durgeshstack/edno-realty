import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  customerMapsAutocompleteQuerySchema,
  customerMapsReverseGeocodeQuerySchema,
  discoveryFiltersQuerySchema,
  discoveryProjectIdParamSchema,
  discoveryProjectsQuerySchema,
} from './customer-discovery.schema.js';
import {
  customerAutocompletePlaces,
  customerReverseGeocode,
  getDiscoveryFilters,
  getDiscoveryProjectDetail,
  getDiscoveryStats,
  listDiscoveryCities,
  searchDiscoveryProjects,
} from './customer-discovery.service.js';

export async function searchProjectsHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const query = parseOrThrow(discoveryProjectsQuerySchema, request.query);
  const data = await searchDiscoveryProjects(query);
  return sendSuccess(reply, data, 'Published projects retrieved');
}

export async function getProjectDetailHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const { id } = parseOrThrow(discoveryProjectIdParamSchema, request.params);
  const data = await getDiscoveryProjectDetail(id);
  return sendSuccess(reply, data, 'Project detail retrieved');
}

export async function listCitiesHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const data = await listDiscoveryCities();
  return sendSuccess(reply, data, 'Discovery cities retrieved');
}

export async function getFiltersHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const query = parseOrThrow(discoveryFiltersQuerySchema, request.query);
  const data = await getDiscoveryFilters(query.city_id);
  return sendSuccess(reply, data, 'Discovery filters retrieved');
}

export async function getStatsHandler(
  _request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const data = await getDiscoveryStats();
  return sendSuccess(reply, data, 'Discovery stats retrieved');
}

export async function autocompleteHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const query = parseOrThrow(customerMapsAutocompleteQuerySchema, request.query);
  const data = await customerAutocompletePlaces(query.q, query.city_id, query.lat, query.lng);
  return sendSuccess(reply, data, 'Location suggestions retrieved');
}

export async function reverseGeocodeHandler(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply> {
  const query = parseOrThrow(customerMapsReverseGeocodeQuerySchema, request.query);
  const data = await customerReverseGeocode(query.lat, query.lng);
  return sendSuccess(reply, data, 'Location resolved');
}
