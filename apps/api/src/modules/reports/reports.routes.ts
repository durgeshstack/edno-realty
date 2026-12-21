import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { getReportByCode, type ReportCode, type ReportExportFormat } from '@real-estate/shared';
import { db } from '../../core/database/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  createSavedReportFilterTransactional,
  deleteSavedReportFilterTransactional,
  recordReportExportTransactional,
  updateSavedReportFilterTransactional,
} from './reports.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const createFilterSchema = z.object({
  report_code: z.string().trim().min(1),
  filter_name: z.string().trim().min(2).max(120),
  filter_config: z.record(z.unknown()).default({}),
  is_default: z.boolean().optional().default(false),
});

const updateFilterSchema = z.object({
  filter_name: z.string().trim().min(2).max(120).optional(),
  filter_config: z.record(z.unknown()).optional(),
  is_default: z.boolean().optional(),
});

const logExportSchema = z.object({
  report_code: z.string().trim().min(1),
  export_format: z.enum(['pdf', 'excel']),
  filters: z.record(z.unknown()).optional().default({}),
  row_count: z.coerce.number().int().nonnegative(),
  file_size_bytes: z.coerce.number().int().nonnegative().optional().default(0),
});

function toUser(request: FastifyRequest) {
  return {
    id: request.authUser ? Number(request.authUser.sub) || 1 : 1,
    role: request.authUser?.role ?? 'super_admin',
  };
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

function parseObj(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw);
      return p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return {};
}

async function fetchReportsState(userId: number) {
  const [filterRows, historyRows] = await Promise.all([
    db('saved_report_filters')
      .where({ user_id: userId })
      .orderBy('is_default', 'desc')
      .orderBy('created_at', 'desc'),
    db('report_export_history as rh')
      .leftJoin('users as u', 'u.id', 'rh.user_id')
      .select(
        'rh.*',
        db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS user_name"),
        'u.city_id as user_city_id',
      )
      .orderBy('rh.created_at', 'desc')
      .limit(100),
  ]);

  const saved_filters = filterRows.map((f) => ({
    id: Number(f.id),
    user_id: Number(f.user_id),
    report_code: String(f.report_code) as ReportCode,
    filter_name: String(f.filter_name),
    filter_config: parseObj(f.filter_config),
    is_default: Boolean(f.is_default),
    created_at: toIso(f.created_at),
  }));

  const export_history = historyRows.map((h) => {
    const code = String(h.report_code);
    const def = getReportByCode(code);
    return {
      id: Number(h.id),
      report_code: code as ReportCode,
      report_name: def?.name ?? code,
      user_id: Number(h.user_id),
      user_name: String(h.user_name ?? 'Super Admin'),
      user_city_id: h.user_city_id ? Number(h.user_city_id) : null,
      export_format: String(h.export_format) as ReportExportFormat,
      filters: parseObj(h.filters),
      row_count: Number(h.row_count ?? 0),
      file_name: String(h.file_name),
      file_size_bytes: Number(h.file_size_bytes ?? 0),
      status: h.status === 'failed' ? 'failed' : 'completed',
      created_at: toIso(h.created_at),
    };
  });

  return { saved_filters, export_history };
}

export async function reportsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/state', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    return sendSuccess(reply, await fetchReportsState(toUser(request).id), 'Reports state retrieved');
  });

  app.post('/filters', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createFilterSchema, request.body);
    const user = toUser(request);
    const created = await createSavedReportFilterTransactional(user, {
      report_code: input.report_code as ReportCode,
      filter_name: input.filter_name,
      filter_config: input.filter_config,
      is_default: input.is_default,
    });
    const state = await fetchReportsState(user.id);
    return sendCreated(reply, { created, ...state }, 'Saved filter created');
  });

  app.patch('/filters/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(updateFilterSchema, request.body);
    const user = toUser(request);
    await updateSavedReportFilterTransactional(user, id, input);
    return sendSuccess(reply, await fetchReportsState(user.id), 'Saved filter updated');
  });

  app.delete('/filters/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const user = toUser(request);
    await deleteSavedReportFilterTransactional(user, id);
    return sendSuccess(reply, await fetchReportsState(user.id), 'Saved filter deleted');
  });

  app.post('/exports', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(logExportSchema, request.body);
    const user = toUser(request);
    const today = new Date().toISOString().slice(0, 10);
    const result = await recordReportExportTransactional({
      user,
      report_code: input.report_code as ReportCode,
      raw_query: {
        from: typeof input.filters.from === 'string' ? input.filters.from : today,
        to: typeof input.filters.to === 'string' ? input.filters.to : today,
        page: 1,
        limit: 50,
        sort_order: 'desc',
        format: input.export_format as ReportExportFormat,
      },
      row_count: input.row_count,
      file_size_bytes: input.file_size_bytes,
      export_date: today,
    });
    const state = await fetchReportsState(user.id);
    return sendCreated(reply, { result, ...state }, 'Export recorded');
  });
}
