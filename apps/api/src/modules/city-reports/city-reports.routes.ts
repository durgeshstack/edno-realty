import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { getReportByCode, type ReportCode } from '@real-estate/shared';
import {
  createSavedReportFilterSchema,
  reportExportHistoryQuerySchema,
  reportQuerySchema,
  updateSavedReportFilterSchema,
} from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  createSavedReportFilterTransactional,
  deleteSavedReportFilterTransactional,
  getReportCatalogForUser,
  listReportExportHistory,
  listSavedReportFilters,
  updateSavedReportFilterTransactional,
} from '../reports/reports.service.js';
import {
  executeCityReport,
  exportCityReportExcel,
  resolveCityAdminReportScope,
} from './city-reports.service.js';

const reportCodeParamSchema = z.object({
  reportCode: z.string().trim().min(1),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const catalogQuerySchema = z.object({
  search: z.string().trim().optional(),
});

const savedFiltersQuerySchema = z.object({
  report_code: z.string().trim().optional(),
});

export async function cityReportsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  app.get('/reports/catalog', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAdminReportScope(Number(request.authUser!.sub));
    const query = parseOrThrow(catalogQuerySchema, request.query ?? {});
    const catalog = getReportCatalogForUser({ role: 'city_admin' }, query.search);
    return sendSuccess(reply, { city: scope.city, ...catalog }, 'City report catalog retrieved');
  });

  app.get('/reports/:reportCode', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAdminReportScope(Number(request.authUser!.sub));
    const { reportCode } = parseOrThrow(reportCodeParamSchema, request.params);
    const query = parseOrThrow(reportQuerySchema, request.query ?? {});
    const payload = await executeCityReport(reportCode, query, scope);
    return sendSuccess(reply, payload, 'City report data retrieved');
  });

  app.get('/reports/:reportCode/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAdminReportScope(Number(request.authUser!.sub));
    const { reportCode } = parseOrThrow(reportCodeParamSchema, request.params);
    const query = parseOrThrow(reportQuerySchema, request.query ?? {});
    const exported = await exportCityReportExcel(reportCode, query, scope);
    return reply
      .header('Content-Type', exported.contentType)
      .header('Content-Disposition', `attachment; filename="${exported.fileName}"`)
      .send(exported.buffer);
  });

  app.get('/saved-report-filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAdminReportScope(Number(request.authUser!.sub));
    const query = parseOrThrow(savedFiltersQuerySchema, request.query ?? {});
    const rows = await listSavedReportFilters(scope.user.id, query.report_code, db);
    return sendSuccess(reply, rows, 'Saved report filters retrieved');
  });

  app.post('/saved-report-filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAdminReportScope(Number(request.authUser!.sub));
    const input = parseOrThrow(createSavedReportFilterSchema, request.body);
    const created = await createSavedReportFilterTransactional(scope.user, {
      ...input,
      report_code: input.report_code as ReportCode,
    });
    return sendCreated(reply, created, 'Saved report filter created');
  });

  app.patch('/saved-report-filters/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAdminReportScope(Number(request.authUser!.sub));
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(updateSavedReportFilterSchema, request.body);
    const updated = await updateSavedReportFilterTransactional(scope.user, id, input);
    return sendSuccess(reply, updated, 'Saved report filter updated');
  });

  app.delete('/saved-report-filters/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAdminReportScope(Number(request.authUser!.sub));
    const { id } = parseOrThrow(idParamSchema, request.params);
    const deleted = await deleteSavedReportFilterTransactional(scope.user, id);
    return sendSuccess(reply, deleted, 'Saved report filter deleted');
  });

  app.get('/report-export-history', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const scope = await resolveCityAdminReportScope(Number(request.authUser!.sub));
    const query = parseOrThrow(reportExportHistoryQuerySchema, request.query ?? {});
    const rows = await listReportExportHistory(query, scope.user, db);
    const enriched = rows.map((r) => ({
      ...r,
      report_name: getReportByCode(String(r.report_code))?.name ?? r.report_code,
    }));
    return sendSuccess(reply, enriched, 'City report export history retrieved');
  });
}
