import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db } from '../../core/database/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import { recordAuditExport } from './audit.service.js';

const exportAuditSchema = z.object({
  entity_type: z.enum(['audit_log', 'login_history']),
  file_name: z.string().trim().min(1).max(255),
  row_count: z.coerce.number().int().nonnegative(),
});

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

export async function auditRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_req, reply) => {
    const [logs, logins] = await Promise.all([
      db('audit_logs as al')
        .leftJoin('users as u', 'u.id', 'al.user_id')
        .leftJoin('users as imp', 'imp.id', 'al.impersonator_id')
        .select(
          'al.*',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS user_name"),
          'u.role_slug as user_role',
          'u.email as user_email',
          db.raw("NULLIF(TRIM(COALESCE(imp.first_name, '') || ' ' || COALESCE(imp.last_name, '')), '') AS impersonator_name"),
        )
        .orderBy('al.created_at', 'desc')
        .limit(200),
      db('login_history as lh')
        .leftJoin('users as u', 'u.id', 'lh.user_id')
        .select(
          'lh.*',
          db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS user_name"),
          'u.email as user_email',
        )
        .orderBy('lh.created_at', 'desc')
        .limit(200),
    ]);

    const auditLogs = logs.map((r) => ({
      id: Number(r.id),
      user_type: String(r.user_type ?? 'user'),
      user_id: r.user_id ? Number(r.user_id) : null,
      user_name: String(r.user_name ?? 'System'),
      user_role: String(r.user_role ?? 'system').replace(/_/g, ' '),
      user_email: r.user_email ? String(r.user_email) : null,
      entity_type: String(r.entity_type),
      entity_id: r.entity_id ? Number(r.entity_id) : 0,
      entity_label: r.entity_label ? String(r.entity_label) : null,
      city_id: r.city_id ? Number(r.city_id) : null,
      action: String(r.action),
      old_value: typeof r.old_value === 'string' ? JSON.parse(r.old_value) : (r.old_value ?? null),
      new_value: typeof r.new_value === 'string' ? JSON.parse(r.new_value) : (r.new_value ?? null),
      ip_address: r.ip_address ? String(r.ip_address) : null,
      user_agent: r.user_agent ? String(r.user_agent) : null,
      impersonator_id: r.impersonator_id ? Number(r.impersonator_id) : null,
      impersonator_name: r.impersonator_name ? String(r.impersonator_name) : null,
      created_at: toIso(r.created_at),
    }));

    const loginHistory = logins.map((l) => ({
      id: Number(l.id),
      user_type: String(l.user_type ?? 'user'),
      user_id: l.user_id ? Number(l.user_id) : null,
      user_name: String(l.user_name ?? l.user_email ?? 'Unknown'),
      user_email: String(l.user_email ?? ''),
      status: String(l.status ?? 'success'),
      failure_reason: l.failure_reason ? String(l.failure_reason) : null,
      ip_address: l.ip_address ? String(l.ip_address) : null,
      user_agent: l.user_agent ? String(l.user_agent) : null,
      created_at: toIso(l.created_at),
    }));

    return sendSuccess(reply, { audit_logs: auditLogs, login_history: loginHistory }, 'Audit logs retrieved');
  });

  app.post('/export-record', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(exportAuditSchema, request.body);
    const actorId = request.authUser ? Number(request.authUser.sub) || 1 : 1;
    const today = new Date().toISOString().slice(0, 10);
    await recordAuditExport({
      prefix: input.entity_type === 'audit_log' ? 'AuditLogs' : 'LoginHistory',
      entity_type: input.entity_type,
      raw_query: { format: 'excel', page: 1, limit: 50 },
      row_count: input.row_count,
      export_date: today,
      user: { id: actorId, role: request.authUser?.role ?? 'super_admin' },
    });
    return sendSuccess(reply, { logged: true }, 'Export recorded');
  });
}
