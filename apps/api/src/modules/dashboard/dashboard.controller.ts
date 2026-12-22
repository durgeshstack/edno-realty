import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  cityAdminDashboardQuerySchema,
  superAdminDashboardQuerySchema,
} from '@real-estate/validation';
import { UnauthorizedError } from '../../core/errors/index.js';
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

  private getAuthUserId(request: FastifyRequest): number {
    const userId = Number(request.authUser?.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new UnauthorizedError('Valid user identity required');
    }
    return userId;
  }

  cityAdminSummary = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCityAdminSummary(userId, query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'City Admin dashboard summary retrieved');
  };

  cityAdminLeadFunnel = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCityAdminLeadFunnel(userId, query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'City Admin lead funnel retrieved');
  };

  cityAdminCommission = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCityAdminCommission(userId, query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'City Admin commission retrieved');
  };

  cityAdminTopEmployees = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCityAdminTopEmployees(userId, query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'City Admin top employees retrieved');
  };

  cityAdminTopPartners = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCityAdminTopPartners(userId, query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'City Admin top partners retrieved');
  };

  cityAdminProjectPerformance = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCityAdminProjectPerformance(userId, query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'City Admin project performance retrieved');
  };

  cityAdminPendingActions = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCityAdminPendingActions(userId, query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'City Admin pending actions retrieved');
  };

  cityAdminActivityFeed = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const result = await this.service.getCityAdminActivityFeed(userId, query);
    applyCacheHeaders(reply, result);
    return sendSuccess(reply, result.payload, 'City Admin activity feed retrieved');
  };

  cityAdminExportPdf = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const exported = await this.service.exportCityAdminDashboard(userId, query, 'pdf', {
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });
    reply.header('Content-Type', exported.contentType);
    reply.header('Content-Disposition', `attachment; filename="${exported.fileName}"`);
    return reply.send(exported.buffer);
  };

  cityAdminExportExcel = async (request: FastifyRequest, reply: FastifyReply) => {
    const userId = this.getAuthUserId(request);
    const query = parseOrThrow(cityAdminDashboardQuerySchema, request.query ?? {});
    const exported = await this.service.exportCityAdminDashboard(userId, query, 'excel', {
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });
    reply.header('Content-Type', exported.contentType);
    reply.header('Content-Disposition', `attachment; filename="${exported.fileName}"`);
    return reply.send(exported.buffer);
  };
}

export const dashboardController = new DashboardController();
