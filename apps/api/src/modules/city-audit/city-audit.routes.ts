import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AuditUserType } from '@real-estate/shared';
import {
  auditLogQuerySchema,
  loginHistoryQuerySchema,
  reportExportHistoryQuerySchema,
} from '@real-estate/validation';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  exportCityAuditLogsExcel,
  exportCityExportHistoryExcel,
  exportCityLoginHistoryExcel,
  getCityAuditDetail,
  getCityEntityTrail,
  getCityUserTrail,
  listCityAuditLogs,
  listCityLoginHistory,
  resolveCityAuditScope,
} from './city-audit.service.js';

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const entityParamSchema = z.object({
  entityType: z.string().trim().min(1),
  entityId: z.coerce.number().int().positive(),
});

const userTrailParamSchema = z.object({
  userType: z.enum(['user', 'partner', 'builder', 'system']),
  userId: z.coerce.number().int().positive(),
});

export async function cityAuditRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  app.get('/audit-logs', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAuditScope(Number(request.authUser!.sub));
    const query = parseOrThrow(auditLogQuerySchema, request.query ?? {});
    const result = await listCityAuditLogs(query, scope);
    return sendSuccess(reply, result, 'City audit logs retrieved');
  });

  app.get('/audit-logs/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAuditScope(Number(request.authUser!.sub));
    const query = parseOrThrow(auditLogQuerySchema, request.query ?? {});
    const exported = await exportCityAuditLogsExcel(query, scope);
    return reply
      .header('Content-Type', exported.contentType)
      .header('Content-Disposition', `attachment; filename="${exported.fileName}"`)
      .send(exported.buffer);
  });

  app.get('/audit-logs/entity/:entityType/:entityId', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAuditScope(Number(request.authUser!.sub));
    const { entityType, entityId } = parseOrThrow(entityParamSchema, request.params);
    const result = await getCityEntityTrail(entityType, entityId, scope);
    return sendSuccess(reply, result, 'City entity audit trail retrieved');
  });

  app.get('/audit-logs/user/:userType/:userId', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAuditScope(Number(request.authUser!.sub));
    const { userType, userId } = parseOrThrow(userTrailParamSchema, request.params);
    const query = parseOrThrow(auditLogQuerySchema, request.query ?? {});
    const result = await getCityUserTrail(userType as AuditUserType, userId, query, scope);
    return sendSuccess(reply, result, 'City user audit trail retrieved');
  });

  app.get('/audit-logs/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAuditScope(Number(request.authUser!.sub));
    const { id } = parseOrThrow(idParamSchema, request.params);
    const result = await getCityAuditDetail(id, scope);
    return sendSuccess(reply, result, 'City audit log detail retrieved');
  });

  app.get('/login-history', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAuditScope(Number(request.authUser!.sub));
    const query = parseOrThrow(loginHistoryQuerySchema, request.query ?? {});
    const result = await listCityLoginHistory(query, scope);
    return sendSuccess(reply, result, 'City login history retrieved');
  });

  app.get('/login-history/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAuditScope(Number(request.authUser!.sub));
    const query = parseOrThrow(loginHistoryQuerySchema, request.query ?? {});
    const exported = await exportCityLoginHistoryExcel(query, scope);
    return reply
      .header('Content-Type', exported.contentType)
      .header('Content-Disposition', `attachment; filename="${exported.fileName}"`)
      .send(exported.buffer);
  });

  app.get('/report-export-history/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAuditScope(Number(request.authUser!.sub));
    const query = parseOrThrow(reportExportHistoryQuerySchema, request.query ?? {});
    const exported = await exportCityExportHistoryExcel(query, scope);
    return reply
      .header('Content-Type', exported.contentType)
      .header('Content-Disposition', `attachment; filename="${exported.fileName}"`)
      .send(exported.buffer);
  });
}
