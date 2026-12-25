import crypto from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type {
  CityCommunicationDetailRecord,
  CityCommunicationListItem,
  CityCommunicationsStatsResponse,
} from '@real-estate/shared';
import { cityCommunicationsListQuerySchema } from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
const entityParamSchema = z.object({
  entityType: z.enum(['lead', 'customer', 'booking']),
  entityId: z.coerce.number().int().positive(),
});
const employeeParamSchema = z.object({ userId: z.coerce.number().int().positive() });
const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

function toNum(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

function maskMobile(mobile: string | null | undefined): string {
  if (!mobile) return '—';
  const s = String(mobile).trim();
  if (s.length < 6) return '****';
  return `${s.slice(0, 5)}****${s.slice(-1)}`;
}

function formatDuration(sec: number | null): string | null {
  if (sec === null || sec === undefined) return null;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}m ${rem}s`;
}

function signRecordingUrl(rawUrl: string): string {
  const exp = Math.floor(Date.now() / 1000) + 300;
  const sig = crypto.createHash('sha256').update(`${rawUrl}:${exp}`).digest('hex').slice(0, 16);
  const sep = rawUrl.includes('?') ? '&' : '?';
  return `${rawUrl}${sep}expires=${exp}&sig=${sig}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildExcelBuffer(rows: CityCommunicationListItem[], cityName: string): Buffer {
  const headers = [
    'ID',
    'Date/Time',
    'Channel',
    'Direction',
    'Entity',
    'Customer Name',
    'Customer Mobile',
    'Content',
    'Duration',
    'Status',
    'Employee',
    'Provider Reference',
  ];
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');
  const dataXml = rows
    .map((r) => {
      const cells = [
        r.id,
        r.created_at,
        r.channel,
        r.direction,
        r.entity.label,
        r.customer?.name ?? '—',
        r.customer?.mobile ?? '—',
        r.content ?? '—',
        r.duration_formatted ?? '—',
        r.status ?? '—',
        r.user?.name ?? 'System',
        r.provider_ref ?? '—',
      ]
        .map((c) => `<Cell><Data ss:Type="String">${escapeXml(String(c))}</Data></Cell>`)
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="${escapeXml(`Communications ${cityName}`)}"><Table><Row>${headerXml}</Row>${dataXml}</Table></Worksheet>
</Workbook>`;
  return Buffer.from(xml, 'utf8');
}

async function resolveCityScope(request: FastifyRequest): Promise<{
  actorId: number;
  city: { id: number; name: string; state_code?: string };
}> {
  const actorId = Number(request.authUser?.sub);
  if (!Number.isInteger(actorId) || actorId <= 0) {
    throw new UnauthorizedError('Valid user identity required');
  }
  const row = await db('users as u')
    .join('cities as c', 'c.id', 'u.city_id')
    .leftJoin('states as s', 's.id', 'c.state_id')
    .where('u.id', actorId)
    .where('u.role_slug', 'city_admin')
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .select('c.id', 'c.name', 's.code as state_code')
    .first();

  if (!row) {
    throw new ForbiddenError('City Admin must be assigned to an active city');
  }
  return {
    actorId,
    city: {
      id: Number(row.id),
      name: String(row.name),
      state_code: row.state_code ? String(row.state_code) : undefined,
    },
  };
}

function applyCityScope(qb: ReturnType<typeof db>, cityId: number) {
  return qb.where((sub) => {
    sub
      .where((q) =>
        q.where('c.entity_type', 'lead').whereIn('c.entity_id', db('leads').where('city_id', cityId).select('id')),
      )
      .orWhere((q) =>
        q.where('c.entity_type', 'customer').whereIn('c.entity_id', db('customers').where('city_id', cityId).select('id')),
      )
      .orWhere((q) =>
        q.where('c.entity_type', 'booking').whereIn(
          'c.entity_id',
          db('bookings as bk').join('projects as p', 'p.id', 'bk.project_id').where('p.city_id', cityId).select('bk.id'),
        ),
      );
  });
}

async function fetchCommunications(
  cityId: number,
  query: z.infer<typeof cityCommunicationsListQuerySchema>,
  maskPii: boolean,
) {
  const qb = db('communications as c')
    .leftJoin('users as u', 'u.id', 'c.user_id')
    .leftJoin('roles as r', 'r.slug', 'u.role_slug')
    .leftJoin('leads as l', function () {
      this.on('l.id', '=', 'c.entity_id').andOnVal('c.entity_type', '=', 'lead');
    })
    .leftJoin('bookings as bk', function () {
      this.on('bk.id', '=', 'c.entity_id').andOnVal('c.entity_type', '=', 'booking');
    })
    .leftJoin('customers as cu', function () {
      this.on(
        db.raw(
          "cu.id = CASE WHEN c.entity_type = 'customer' THEN c.entity_id WHEN c.entity_type = 'lead' THEN l.customer_id WHEN c.entity_type = 'booking' THEN bk.customer_id ELSE NULL END",
        ),
      );
    });

  applyCityScope(qb, cityId);

  if (query.channel !== 'all') qb.where('c.channel', query.channel);
  if (query.direction !== 'all') qb.where('c.direction', query.direction);
  if (query.entity_type !== 'all') qb.where('c.entity_type', query.entity_type);
  if (query.entity_id) qb.where('c.entity_id', query.entity_id);
  if (query.user_id) qb.where('c.user_id', query.user_id);
  if (query.status !== 'all') qb.where('c.status', query.status);
  if (query.date_from) qb.where('c.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
  if (query.date_to) qb.where('c.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
  if (query.has_recording === 'true') qb.whereNotNull('c.recording_url');
  else if (query.has_recording === 'false') qb.whereNull('c.recording_url');
  if (query.search) {
    const term = `%${query.search}%`;
    qb.where((sub) => {
      sub
        .whereILike('c.content', term)
        .orWhereILike('c.provider_ref', term)
        .orWhereILike('cu.first_name', term)
        .orWhereILike('cu.last_name', term)
        .orWhereILike('cu.mobile', term);
    });
  }

  const total = toNum((await qb.clone().count('* as cnt').first())?.cnt);
  const offset = (query.page - 1) * query.limit;
  const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';
  const sortCol =
    query.sort_by === 'duration' ? 'c.duration' : query.sort_by === 'channel' ? 'c.channel' : 'c.created_at';

  const rows = await qb
    .orderBy(sortCol, sortDir)
    .orderBy('c.id', 'desc')
    .limit(query.limit)
    .offset(offset)
    .select(
      'c.*',
      'u.first_name as user_first',
      'u.last_name as user_last',
      'r.name as role_name',
      'l.lead_code',
      'bk.booking_code',
      'cu.id as cust_id',
      'cu.customer_code',
      'cu.first_name as cust_first',
      'cu.last_name as cust_last',
      'cu.mobile as cust_mobile',
    );

  const data: CityCommunicationListItem[] = rows.map((row) => {
    const eType = String(row.entity_type);
    const eId = Number(row.entity_id);
    const label =
      eType === 'lead'
        ? String(row.lead_code ?? `LEAD-${eId}`)
        : eType === 'booking'
          ? String(row.booking_code ?? `BOOK-${eId}`)
          : String(row.customer_code ?? `CUST-${eId}`);
    const dur = row.duration !== null && row.duration !== undefined ? Number(row.duration) : null;
    const custName = `${String(row.cust_first ?? '')} ${String(row.cust_last ?? '')}`.trim();

    return {
      id: Number(row.id),
      entity: { type: eType, id: eId, label },
      customer: row.cust_id
        ? {
            id: Number(row.cust_id),
            name: custName || String(row.customer_code ?? 'Customer'),
            mobile: maskPii ? maskMobile(String(row.cust_mobile ?? '')) : String(row.cust_mobile ?? ''),
          }
        : null,
      channel: String(row.channel),
      direction: String(row.direction),
      content: row.content ? String(row.content) : null,
      duration: dur,
      duration_formatted: formatDuration(dur),
      has_recording: Boolean(row.recording_url),
      status: row.status ? String(row.status) : null,
      user: row.user_id
        ? {
            id: Number(row.user_id),
            name: `${String(row.user_first ?? '')} ${String(row.user_last ?? '')}`.trim(),
            role: String(row.role_name ?? 'Employee'),
          }
        : null,
      provider_ref: row.provider_ref ? String(row.provider_ref) : null,
      created_at: toIso(row.created_at),
    };
  });

  return { data, total };
}

export async function cityCommunicationsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  app.get('/communications', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const query = parseOrThrow(cityCommunicationsListQuerySchema, request.query ?? {});
    const [{ data, total }, empRows] = await Promise.all([
      fetchCommunications(city.id, query, true),
      db('users as u')
        .leftJoin('roles as r', 'r.slug', 'u.role_slug')
        .where({ 'u.city_id': city.id, 'u.role_category': 'internal' })
        .whereNull('u.deleted_at')
        .orderBy('u.first_name', 'asc')
        .select('u.id', 'u.first_name', 'u.last_name', 'r.name as role_name'),
    ]);

    return sendSuccess(
      reply,
      {
        data,
        city,
        pagination: {
          current_page: query.page,
          per_page: query.limit,
          total,
          total_pages: Math.max(1, Math.ceil(total / query.limit)),
        },
        options: {
          employees: empRows.map((e) => ({
            id: Number(e.id),
            name: `${String(e.first_name)} ${String(e.last_name ?? '')}`.trim(),
            role: String(e.role_name ?? 'Employee'),
          })),
        },
      },
      'Communications retrieved',
    );
  });

  app.get('/communications/stats', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const qb = db('communications as c')
      .leftJoin('users as u', 'u.id', 'c.user_id')
      .leftJoin('roles as r', 'r.slug', 'u.role_slug');
    applyCityScope(qb, city.id);

    const rows = await qb
      .whereRaw("c.created_at >= date_trunc('month', NOW())")
      .select('c.channel', 'c.status', 'c.recording_url', 'c.created_at', 'u.id as user_id', 'u.first_name', 'u.last_name', 'r.name as role_name');

    const todayStr = new Date().toISOString().slice(0, 10);
    const today = { total: 0, calls: 0, whatsapp: 0, sms: 0, email: 0 };
    const month = { total: 0, calls: 0, whatsapp: 0, sms: 0, email: 0, by_status: {} as Record<string, number> };
    const empMap = new Map<number, { user_id: number; name: string; role: string; total: number; calls: number; whatsapp: number; sms: number; email: number }>();
    let recordings_available = 0;

    for (const r of rows) {
      const ch = String(r.channel);
      const st = String(r.status ?? 'completed');
      const createdDate = toIso(r.created_at).slice(0, 10);

      month.total += 1;
      if (ch === 'call') month.calls += 1;
      else if (ch === 'whatsapp') month.whatsapp += 1;
      else if (ch === 'sms') month.sms += 1;
      else if (ch === 'email') month.email += 1;
      month.by_status[st] = (month.by_status[st] ?? 0) + 1;

      if (createdDate === todayStr) {
        today.total += 1;
        if (ch === 'call') today.calls += 1;
        else if (ch === 'whatsapp') today.whatsapp += 1;
        else if (ch === 'sms') today.sms += 1;
        else if (ch === 'email') today.email += 1;
      }

      if (r.recording_url) recordings_available += 1;

      if (r.user_id) {
        const uid = Number(r.user_id);
        const emp = empMap.get(uid) ?? {
          user_id: uid,
          name: `${String(r.first_name ?? '')} ${String(r.last_name ?? '')}`.trim(),
          role: String(r.role_name ?? 'Employee'),
          total: 0,
          calls: 0,
          whatsapp: 0,
          sms: 0,
          email: 0,
        };
        emp.total += 1;
        if (ch === 'call') emp.calls += 1;
        else if (ch === 'whatsapp') emp.whatsapp += 1;
        else if (ch === 'sms') emp.sms += 1;
        else if (ch === 'email') emp.email += 1;
        empMap.set(uid, emp);
      }
    }

    const stats: CityCommunicationsStatsResponse = {
      city_id: city.id,
      today,
      this_month: month,
      by_employee: Array.from(empMap.values()),
      recordings_available,
    };

    return sendSuccess(reply, stats, 'Communication stats retrieved');
  });

  app.get('/communications/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { actorId, city } = await resolveCityScope(request);
    const query = parseOrThrow(cityCommunicationsListQuerySchema, {
      ...(request.query as Record<string, unknown> | undefined),
      page: 1,
      limit: 5000,
    });
    const { data } = await fetchCommunications(city.id, query, false);
    const buffer = buildExcelBuffer(data, city.name);

    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'report_export',
      entity_id: city.id,
      entity_label: `Communications_${city.name}`,
      city_id: city.id,
      action: 'export',
      old_value: null,
      new_value: { exported_count: data.length },
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });

    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="Communications_${new Date().toISOString().slice(0, 10)}.xls"`);
    return reply.send(buffer);
  });

  app.get(
    '/communications/entity/:entityType/:entityId',
    { preHandler },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { city } = await resolveCityScope(request);
      const { entityType, entityId } = parseOrThrow(entityParamSchema, request.params);
      const { page, limit } = parseOrThrow(pageQuerySchema, request.query ?? {});

      const query = cityCommunicationsListQuerySchema.parse({
        entity_type: entityType,
        entity_id: entityId,
        page,
        limit,
      });
      const { data, total } = await fetchCommunications(city.id, query, true);

      return sendSuccess(
        reply,
        {
          entity_type: entityType,
          entity_id: entityId,
          total_communications: total,
          data,
          pagination: {
            current_page: page,
            per_page: limit,
            total,
            total_pages: Math.max(1, Math.ceil(total / limit)),
          },
        },
        'Entity communications retrieved',
      );
    },
  );

  app.get(
    '/communications/employee/:userId',
    { preHandler },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { city } = await resolveCityScope(request);
      const { userId } = parseOrThrow(employeeParamSchema, request.params);
      const { page, limit } = parseOrThrow(pageQuerySchema, request.query ?? {});

      const emp = await db('users as u')
        .leftJoin('roles as r', 'r.slug', 'u.role_slug')
        .where({ 'u.id': userId, 'u.city_id': city.id, 'u.role_category': 'internal' })
        .whereNull('u.deleted_at')
        .select('u.id', 'u.employee_code', 'u.first_name', 'u.last_name', 'r.name as role_name')
        .first();
      if (!emp) throw new NotFoundError('Employee not found in your city');

      const query = cityCommunicationsListQuerySchema.parse({
        user_id: userId,
        page,
        limit,
      });
      const { data, total } = await fetchCommunications(city.id, query, true);

      return sendSuccess(
        reply,
        {
          user_id: userId,
          employee_code: emp.employee_code ? String(emp.employee_code) : null,
          name: `${String(emp.first_name)} ${String(emp.last_name ?? '')}`.trim(),
          role: String(emp.role_name ?? 'Employee'),
          total_communications: total,
          data,
          pagination: {
            current_page: page,
            per_page: limit,
            total,
            total_pages: Math.max(1, Math.ceil(total / limit)),
          },
        },
        'Employee communications retrieved',
      );
    },
  );

  app.get('/communications/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const { id } = parseOrThrow(idParamSchema, request.params);

    const qb = db('communications as c')
      .leftJoin('users as u', 'u.id', 'c.user_id')
      .leftJoin('roles as r', 'r.slug', 'u.role_slug')
      .leftJoin('leads as l', function () {
        this.on('l.id', '=', 'c.entity_id').andOnVal('c.entity_type', '=', 'lead');
      })
      .leftJoin('bookings as bk', function () {
        this.on('bk.id', '=', 'c.entity_id').andOnVal('c.entity_type', '=', 'booking');
      })
      .leftJoin('customers as cu', function () {
        this.on(
          db.raw(
            "cu.id = CASE WHEN c.entity_type = 'customer' THEN c.entity_id WHEN c.entity_type = 'lead' THEN l.customer_id WHEN c.entity_type = 'booking' THEN bk.customer_id ELSE NULL END",
          ),
        );
      })
      .where('c.id', id);

    applyCityScope(qb, city.id);

    const row = await qb
      .select(
        'c.*',
        'u.employee_code',
        'u.first_name as user_first',
        'u.last_name as user_last',
        'r.name as role_name',
        'l.lead_code',
        'bk.booking_code',
        'cu.id as cust_id',
        'cu.customer_code',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'cu.email as cust_email',
      )
      .first();

    if (!row) throw new NotFoundError('Communication not found in your city');

    const eType = String(row.entity_type);
    const eId = Number(row.entity_id);
    const label =
      eType === 'lead'
        ? String(row.lead_code ?? `LEAD-${eId}`)
        : eType === 'booking'
          ? String(row.booking_code ?? `BOOK-${eId}`)
          : String(row.customer_code ?? `CUST-${eId}`);
    const viewLink =
      eType === 'lead'
        ? `/city-admin/leads/${eId}`
        : eType === 'booking'
          ? `/city-admin/bookings/${eId}`
          : `/city-admin/customers/${eId}`;

    const dur = row.duration !== null && row.duration !== undefined ? Number(row.duration) : null;
    const rawRecording = row.recording_url ? String(row.recording_url) : null;

    const detail: CityCommunicationDetailRecord = {
      id: Number(row.id),
      entity: { type: eType, id: eId, label, view_link: viewLink },
      customer: row.cust_id
        ? {
            id: Number(row.cust_id),
            customer_code: row.customer_code ? String(row.customer_code) : null,
            name: `${String(row.cust_first ?? '')} ${String(row.cust_last ?? '')}`.trim(),
            mobile: String(row.cust_mobile ?? ''),
            email: row.cust_email ? String(row.cust_email) : null,
            view_link: `/city-admin/customers/${Number(row.cust_id)}`,
          }
        : null,
      channel: String(row.channel),
      direction: String(row.direction),
      content: row.content ? String(row.content) : null,
      duration: dur,
      duration_formatted: formatDuration(dur),
      has_recording: Boolean(rawRecording),
      recording_signed_url: rawRecording ? signRecordingUrl(rawRecording) : null,
      recording_expires_in: rawRecording ? 300 : null,
      provider_ref: row.provider_ref ? String(row.provider_ref) : null,
      status: row.status ? String(row.status) : null,
      user: row.user_id
        ? {
            id: Number(row.user_id),
            employee_code: row.employee_code ? String(row.employee_code) : null,
            name: `${String(row.user_first ?? '')} ${String(row.user_last ?? '')}`.trim(),
            role: String(row.role_name ?? 'Employee'),
            view_link: `/city-admin/employees/${Number(row.user_id)}`,
          }
        : null,
      created_at: toIso(row.created_at),
      actions_available: {
        can_play_recording: Boolean(rawRecording),
        can_download_recording: Boolean(rawRecording),
        can_edit: false,
        can_delete: false,
      },
    };

    return sendSuccess(reply, detail, 'Communication retrieved');
  });

  app.get('/communications/:id/recording', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { actorId, city } = await resolveCityScope(request);
    const { id } = parseOrThrow(idParamSchema, request.params);

    const qb = db('communications as c').where('c.id', id);
    applyCityScope(qb, city.id);
    const row = await qb.select('c.id', 'c.recording_url', 'c.duration').first();

    if (!row || !row.recording_url) {
      throw new NotFoundError('No recording available for this communication');
    }

    const signedUrl = signRecordingUrl(String(row.recording_url));
    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'communication',
      entity_id: id,
      entity_label: `comm-${id}`,
      city_id: city.id,
      action: 'recording_download',
      old_value: null,
      new_value: { communication_id: id },
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });

    return sendSuccess(
      reply,
      {
        recording_signed_url: signedUrl,
        expires_in: 300,
        file_name: `call-${id}.mp3`,
        duration: row.duration !== null ? Number(row.duration) : null,
      },
      'Recording URL generated',
    );
  });
}
