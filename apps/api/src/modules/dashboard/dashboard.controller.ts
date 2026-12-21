import type { FastifyReply, FastifyRequest } from 'fastify';
import { superAdminDashboardQuerySchema } from '@real-estate/validation';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import type { CachedResult } from './dashboard.service.js';
import { dashboardService, type DashboardService } from './dashboard.service.js';

function applyCacheHeaders<T>(reply: FastifyReply, result: CachedResult<T>): void {
  reply.header('X-Cache', result.cacheStatus);
  reply.header('X-Cache-TTL', String(result.ttlSeconds));
  reply.header('Cache-Control', `private, max-age=${result.ttlSeconds}`);
}

export class DashboardController {
  constructor(private readonly service: DashboardService = dashboardService) {}

  filterOptions = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getFilterOptions(query.bypass_cache);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'Dashboard filter options retrieved');
  };

  summary = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getSummary(query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'Dashboard summary retrieved');
  };

  leadFunnel = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getLeadFunnel(query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'Lead funnel retrieved');
  };

  commission = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCommission(query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'Commission summary retrieved');
  };

  finance = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getFinance(query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'Finance summary retrieved');
  };

  cityPerformance = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCityPerformance(query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'City performance retrieved');
  };

  topPartners = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getTopPartners(query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'Top partners retrieved');
  };

  employeePerformance = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getEmployeePerformance(query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'Employee performance retrieved');
  };

  activityFeed = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getActivityFeed(query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'Activity feed retrieved');
  };

  alerts = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseOrThrow(superAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getAlerts(query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'Alerts retrieved');
  };
}

export const dashboardController = new DashboardController();
