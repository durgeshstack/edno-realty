import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type {
  CityBuilderDetailRecord,
  CityBuilderListItem,
  CityBuildersStatsResponse,
  CityExternalCityRef,
  CityPartnerDetailRecord,
  CityPartnerListItem,
  CityPartnersStatsResponse,
} from '@real-estate/shared';
import {
  cityBuildersListQuerySchema,
  cityPartnersListQuerySchema,
} from '@real-estate/validation';
import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError, UnauthorizedError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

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

function maskPan(pan: string | null | undefined): string | null {
  if (!pan) return null;
  const s = String(pan).trim();
  if (s.length < 6) return '****';
  return `${s.slice(0, 2)}****${s.slice(-4)}`;
}

function maskBankAccount(acc: string | null | undefined): string | null {
  if (!acc) return null;
  const s = String(acc).trim();
  if (s.length <= 4) return 'XXXX';
  return `XXXX${s.slice(-4)}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildExcelBuffer(sheetName: string, headers: string[], rows: Array<Array<unknown>>): Buffer {
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');
  const dataXml = rows
    .map((row) => {
      const cells = row
        .map((c) => `<Cell><Data ss:Type="String">${escapeXml(String(c ?? '—'))}</Data></Cell>`)
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="${escapeXml(sheetName)}"><Table><Row>${headerXml}</Row>${dataXml}</Table></Worksheet>
</Workbook>`;
  return Buffer.from(xml, 'utf8');
}

async function resolveCityScope(request: FastifyRequest): Promise<{
  actorId: number;
  city: CityExternalCityRef;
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

async function fetchBuildersInCity(cityId: number, query: z.infer<typeof cityBuildersListQuerySchema>) {
  const qb = db('builders as b')
    .join('builder_city_mappings as bcm', 'bcm.builder_id', 'b.id')
    .where('bcm.city_id', cityId)
    .where('bcm.status', 'active')
    .whereIn('b.status', ['active', 'suspended'])
    .whereNull('b.deleted_at');

  if (query.type !== 'all') qb.where('b.type', query.type);
  if (query.status !== 'all') qb.where('b.status', query.status);
  if (query.project_type !== 'all') {
    qb.whereExists((sub) => {
      sub
        .select(db.raw('1'))
        .from('projects as p_ft')
        .whereRaw('p_ft.builder_id = b.id')
        .where('p_ft.city_id', cityId)
        .where('p_ft.project_type', query.project_type)
        .whereNull('p_ft.deleted_at');
    });
  }
  if (query.search) {
    const term = `%${query.search}%`;
    qb.where((sub) => {
      sub
        .whereILike('b.name', term)
        .orWhereILike('b.builder_code', term)
        .orWhereILike('b.contact_email', term)
        .orWhereILike('b.contact_mobile', term);
    });
  }

  const countRow = await qb.clone().count('* as cnt').first();
  const total = toNum(countRow?.cnt);

  const offset = (query.page - 1) * query.limit;
  const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';

  const rowsQuery = qb
    .select(
      'b.id',
      'b.builder_code',
      'b.name',
      'b.type',
      'b.rera_number',
      'b.authorized_contact',
      'b.contact_email',
      'b.contact_mobile',
      'b.login_email',
      'b.status',
      'b.created_at',
      'bcm.status as city_mapping_status',
      'bcm.created_at as city_mapped_since',
      db.raw(
        '(SELECT COUNT(*)::int FROM projects p WHERE p.builder_id = b.id AND p.city_id = ? AND p.deleted_at IS NULL) as own_city_projects_count',
        [cityId],
      ),
      db.raw(
        '(SELECT COUNT(*)::int FROM units u JOIN projects p ON p.id = u.project_id WHERE p.builder_id = b.id AND p.city_id = ? AND u.deleted_at IS NULL AND p.deleted_at IS NULL) as own_city_units_count',
        [cityId],
      ),
      db.raw(
        '(SELECT COUNT(*)::int FROM bookings bk JOIN projects p ON p.id = bk.project_id WHERE p.builder_id = b.id AND p.city_id = ?) as own_city_bookings_count',
        [cityId],
      ),
      db.raw(
        "(SELECT COUNT(*)::int FROM bookings bk JOIN projects p ON p.id = bk.project_id WHERE p.builder_id = b.id AND p.city_id = ? AND bk.status = 'confirmed') as own_city_confirmed_bookings",
        [cityId],
      ),
    )
    .limit(query.limit)
    .offset(offset);

  if (query.sort_by === 'name') rowsQuery.orderBy('b.name', sortDir);
  else if (query.sort_by === 'projects_count') rowsQuery.orderByRaw(`own_city_projects_count ${sortDir}`);
  else rowsQuery.orderBy('b.created_at', sortDir);

  const rows = await rowsQuery;

  const data: CityBuilderListItem[] = rows.map((r) => ({
    id: Number(r.id),
    builder_code: String(r.builder_code),
    name: String(r.name),
    type: String(r.type),
    rera_number: r.rera_number ? String(r.rera_number) : null,
    contact_person: r.authorized_contact ? String(r.authorized_contact) : null,
    contact_email: r.contact_email ? String(r.contact_email) : null,
    contact_mobile: r.contact_mobile ? String(r.contact_mobile) : null,
    login_email: String(r.login_email),
    status: String(r.status),
    city_mapping_status: String(r.city_mapping_status),
    city_mapped_since: toIso(r.city_mapped_since),
    own_city_projects_count: toNum(r.own_city_projects_count),
    own_city_units_count: toNum(r.own_city_units_count),
    own_city_bookings_count: toNum(r.own_city_bookings_count),
    own_city_confirmed_bookings: toNum(r.own_city_confirmed_bookings),
    created_at: toIso(r.created_at),
  }));

  return { data, total };
}

async function fetchPartnersInCity(
  cityId: number,
  query: z.infer<typeof cityPartnersListQuerySchema>,
  maskPii: boolean,
) {
  const qb = db('partners as p')
    .join('partner_city_mappings as pcm', 'pcm.partner_id', 'p.id')
    .where('pcm.city_id', cityId)
    .where('pcm.status', 'active')
    .whereIn('p.status', ['approved', 'suspended'])
    .whereNull('p.deleted_at');

  if (query.category !== 'all') qb.where('p.category', query.category);
  if (query.status !== 'all') qb.where('p.status', query.status);
  if (query.search) {
    const term = `%${query.search}%`;
    qb.where((sub) => {
      sub
        .whereILike('p.name', term)
        .orWhereILike('p.partner_code', term)
        .orWhereILike('p.referral_code', term)
        .orWhereILike('p.mobile', term)
        .orWhereILike('p.email', term);
    });
  }

  const countRow = await qb.clone().count('* as cnt').first();
  const total = toNum(countRow?.cnt);

  const offset = (query.page - 1) * query.limit;
  const sortDir = query.sort_order === 'asc' ? 'asc' : 'desc';

  const rowsQuery = qb
    .select(
      'p.id',
      'p.partner_code',
      'p.referral_code',
      'p.name',
      'p.category',
      'p.business_name',
      'p.mobile',
      'p.email',
      'p.pan',
      'p.status',
      'p.created_at',
      'pcm.status as city_mapping_status',
      'pcm.created_at as city_mapped_since',
      db.raw(
        '(SELECT COUNT(*)::int FROM leads l WHERE l.source_partner_id = p.id AND l.city_id = ? AND l.deleted_at IS NULL) as own_city_leads_count',
        [cityId],
      ),
      db.raw(
        '(SELECT COUNT(*)::int FROM bookings bk JOIN projects pr ON pr.id = bk.project_id WHERE bk.partner_id = p.id AND pr.city_id = ?) as own_city_bookings_count',
        [cityId],
      ),
      db.raw(
        '(SELECT COALESCE(SUM(pc.total_amount), 0)::numeric FROM partner_commissions pc JOIN bookings bk ON bk.id = pc.booking_id JOIN projects pr ON pr.id = bk.project_id WHERE pc.partner_id = p.id AND pr.city_id = ?) as own_city_commission_earned',
        [cityId],
      ),
      db.raw(
        "(SELECT COALESCE(SUM(pc.total_amount), 0)::numeric FROM partner_commissions pc JOIN bookings bk ON bk.id = pc.booking_id JOIN projects pr ON pr.id = bk.project_id WHERE pc.partner_id = p.id AND pr.city_id = ? AND pc.status = 'paid') as own_city_commission_paid",
        [cityId],
      ),
    )
    .limit(query.limit)
    .offset(offset);

  if (query.sort_by === 'name') rowsQuery.orderBy('p.name', sortDir);
  else if (query.sort_by === 'leads_count') rowsQuery.orderByRaw(`own_city_leads_count ${sortDir}`);
  else if (query.sort_by === 'bookings_count') rowsQuery.orderByRaw(`own_city_bookings_count ${sortDir}`);
  else rowsQuery.orderBy('p.created_at', sortDir);

  const rows = await rowsQuery;

  const data: CityPartnerListItem[] = rows.map((r) => {
    const earned = toNum(r.own_city_commission_earned);
    const paid = toNum(r.own_city_commission_paid);
    return {
      id: Number(r.id),
      partner_code: String(r.partner_code),
      referral_code: r.referral_code ? String(r.referral_code) : null,
      name: String(r.name),
      category: String(r.category),
      business_name: r.business_name ? String(r.business_name) : null,
      mobile: maskPii ? maskMobile(String(r.mobile)) : String(r.mobile ?? ''),
      email: r.email ? String(r.email) : null,
      pan: maskPii ? maskPan(r.pan ? String(r.pan) : null) : r.pan ? String(r.pan) : null,
      status: String(r.status),
      city_mapping_status: String(r.city_mapping_status),
      city_mapped_since: toIso(r.city_mapped_since),
      own_city_leads_count: toNum(r.own_city_leads_count),
      own_city_bookings_count: toNum(r.own_city_bookings_count),
      own_city_commission_earned: earned,
      own_city_commission_paid: paid,
      own_city_commission_payable: Math.max(0, earned - paid),
      created_at: toIso(r.created_at),
    };
  });

  return { data, total };
}

export async function cityExternalRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  // --- Builders (Read-Only) ---
  app.get('/builders', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const query = parseOrThrow(cityBuildersListQuerySchema, request.query ?? {});
    const { data, total } = await fetchBuildersInCity(city.id, query);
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
        filters: {
          search: query.search ?? null,
          type: query.type,
          status: query.status,
        },
      },
      'City builders retrieved',
    );
  });

  app.get('/builders/stats', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const rows = await db('builders as b')
      .join('builder_city_mappings as bcm', 'bcm.builder_id', 'b.id')
      .where('bcm.city_id', city.id)
      .where('bcm.status', 'active')
      .whereIn('b.status', ['active', 'suspended'])
      .whereNull('b.deleted_at')
      .select('b.id', 'b.type', 'b.status', 'b.agreement_document_url');

    const by_type: Record<string, number> = {};
    const by_status: Record<string, number> = {};
    let with_agreement = 0;
    let without_agreement = 0;

    for (const r of rows) {
      const t = String(r.type);
      const s = String(r.status);
      by_type[t] = (by_type[t] ?? 0) + 1;
      by_status[s] = (by_status[s] ?? 0) + 1;
      if (r.agreement_document_url) with_agreement += 1;
      else without_agreement += 1;
    }

    const [projCnt, unitCnt] = await Promise.all([
      db('projects').where({ city_id: city.id }).whereNull('deleted_at').count('* as cnt').first(),
      db('units as u')
        .join('projects as p', 'p.id', 'u.project_id')
        .where('p.city_id', city.id)
        .whereNull('u.deleted_at')
        .whereNull('p.deleted_at')
        .count('* as cnt')
        .first(),
    ]);

    const stats: CityBuildersStatsResponse = {
      city_id: city.id,
      total_builders: rows.length,
      by_type,
      by_status,
      with_agreement,
      without_agreement,
      total_projects: toNum(projCnt?.cnt),
      total_units: toNum(unitCnt?.cnt),
    };
    return sendSuccess(reply, stats, 'City builders stats retrieved');
  });

  app.get('/builders/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { actorId, city } = await resolveCityScope(request);
    const query = parseOrThrow(cityBuildersListQuerySchema, {
      ...(request.query as Record<string, unknown> | undefined),
      page: 1,
      limit: 5000,
    });
    const { data } = await fetchBuildersInCity(city.id, query);
    const buffer = buildExcelBuffer(
      `Builders ${city.name}`,
      [
        'Builder Code',
        'Name',
        'Type',
        'Contact Person',
        'Contact Mobile',
        'Contact Email',
        'RERA',
        'Status',
        'Own City Projects',
        'Own City Units',
        'Own City Bookings',
        'Mapped Since',
      ],
      data.map((b) => [
        b.builder_code,
        b.name,
        b.type,
        b.contact_person ?? '—',
        b.contact_mobile ?? '—',
        b.contact_email ?? '—',
        b.rera_number ?? '—',
        b.status,
        b.own_city_projects_count,
        b.own_city_units_count,
        b.own_city_bookings_count,
        b.city_mapped_since,
      ]),
    );

    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'report_export',
      entity_id: city.id,
      entity_label: `Builders_${city.name}`,
      city_id: city.id,
      action: 'export',
      old_value: null,
      new_value: { exported_count: data.length },
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="Builders_${dateStr}.xls"`);
    return reply.send(buffer);
  });

  app.get('/builders/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const { id } = parseOrThrow(idParamSchema, request.params);

    const row = await db('builders as b')
      .join('builder_city_mappings as bcm', 'bcm.builder_id', 'b.id')
      .where('b.id', id)
      .where('bcm.city_id', city.id)
      .where('bcm.status', 'active')
      .whereIn('b.status', ['active', 'suspended'])
      .whereNull('b.deleted_at')
      .select('b.*', 'bcm.status as city_mapping_status', 'bcm.created_at as city_mapped_since')
      .first();

    if (!row) {
      throw new NotFoundError('Builder not found in your city');
    }

    const [projectRows, unitCountsRows, bookingStatsRow, commissionStatsRow] = await Promise.all([
      db('projects')
        .where({ builder_id: id, city_id: city.id })
        .whereNull('deleted_at')
        .orderBy('created_at', 'desc'),
      db('units as u')
        .join('projects as p', 'p.id', 'u.project_id')
        .where('p.builder_id', id)
        .where('p.city_id', city.id)
        .whereNull('u.deleted_at')
        .whereNull('p.deleted_at')
        .groupBy('u.project_id', 'u.status')
        .select('u.project_id', 'u.status', db.raw('COUNT(*)::int as cnt')),
      db('bookings as bk')
        .join('projects as p', 'p.id', 'bk.project_id')
        .where('p.builder_id', id)
        .where('p.city_id', city.id)
        .select(
          db.raw('COUNT(*)::int as total_bookings'),
          db.raw("COUNT(*) FILTER (WHERE bk.status = 'confirmed')::int as confirmed_bookings"),
          db.raw("COUNT(*) FILTER (WHERE bk.status = 'cancelled')::int as cancelled_bookings"),
          db.raw("COALESCE(SUM(bk.total_value) FILTER (WHERE bk.status = 'confirmed'), 0)::numeric as total_business_value"),
        )
        .first(),
      db('builder_commissions as bc')
        .join('projects as p', 'p.id', 'bc.project_id')
        .where('bc.builder_id', id)
        .where('p.city_id', city.id)
        .select(
          db.raw('COALESCE(SUM(bc.received_amount), 0)::numeric as commission_received'),
          db.raw('COALESCE(SUM(bc.expected_amount - bc.received_amount), 0)::numeric as commission_pending'),
        )
        .first(),
    ]);

    const unitMap = new Map<number, { total: number; available: number; booked: number; sold: number }>();
    let totalUnits = 0;
    let unitsAvailable = 0;
    let unitsBooked = 0;
    let unitsSold = 0;

    for (const u of unitCountsRows) {
      const pid = Number(u.project_id);
      const cnt = toNum(u.cnt);
      const st = String(u.status);
      const entry = unitMap.get(pid) ?? { total: 0, available: 0, booked: 0, sold: 0 };
      entry.total += cnt;
      totalUnits += cnt;
      if (st === 'available') {
        entry.available += cnt;
        unitsAvailable += cnt;
      } else if (st === 'booked') {
        entry.booked += cnt;
        unitsBooked += cnt;
      } else if (st === 'sold') {
        entry.sold += cnt;
        unitsSold += cnt;
      }
      unitMap.set(pid, entry);
    }

    const detail: CityBuilderDetailRecord = {
      id: Number(row.id),
      builder_code: String(row.builder_code),
      name: String(row.name),
      type: String(row.type),
      gstin: row.gstin ? String(row.gstin) : null,
      pan: row.pan ? String(row.pan) : null,
      rera_number: row.rera_number ? String(row.rera_number) : null,
      authorized_contact: row.authorized_contact ? String(row.authorized_contact) : null,
      contact_mobile: row.contact_mobile ? String(row.contact_mobile) : null,
      contact_email: row.contact_email ? String(row.contact_email) : null,
      login_email: String(row.login_email),
      status: String(row.status),
      twofa_enabled: Boolean(row.twofa_enabled),
      last_login_at: row.last_login_at ? toIso(row.last_login_at) : null,
      created_at: toIso(row.created_at),
      city_mapping: {
        city_id: city.id,
        city_name: city.name,
        status: String(row.city_mapping_status),
        mapped_since: toIso(row.city_mapped_since),
      },
      agreement: {
        document_url: row.agreement_document_url ? String(row.agreement_document_url) : null,
        signed_at: row.agreement_signed_at ? toIso(row.agreement_signed_at) : null,
        uploaded: Boolean(row.agreement_document_url),
      },
      summary_own_city: {
        total_projects: projectRows.length,
        published_projects: projectRows.filter((p) => p.status === 'published').length,
        pending_approval_projects: projectRows.filter((p) => p.status === 'pending_approval').length,
        total_units: totalUnits,
        units_available: unitsAvailable,
        units_booked: unitsBooked,
        units_sold: unitsSold,
        total_bookings: toNum(bookingStatsRow?.total_bookings),
        confirmed_bookings: toNum(bookingStatsRow?.confirmed_bookings),
        cancelled_bookings: toNum(bookingStatsRow?.cancelled_bookings),
        total_business_value: toNum(bookingStatsRow?.total_business_value),
        commission_received: toNum(commissionStatsRow?.commission_received),
        commission_pending: Math.max(0, toNum(commissionStatsRow?.commission_pending)),
      },
      projects_in_own_city: projectRows.map((p) => {
        const pid = Number(p.id);
        const u = unitMap.get(pid) ?? { total: 0, available: 0, booked: 0, sold: 0 };
        return {
          id: pid,
          project_code: String(p.project_code),
          name: String(p.name),
          project_type: String(p.project_type),
          status: String(p.status),
          units_count: u.total,
          units_available: u.available,
          units_booked: u.booked,
          units_sold: u.sold,
          submitted_at: p.submitted_at ? toIso(p.submitted_at) : null,
          approved_at: p.approved_at ? toIso(p.approved_at) : null,
        };
      }),
      actions_available: {
        can_edit: false,
        can_suspend: false,
        can_deactivate: false,
        can_impersonate: false,
        can_change_city_mapping: false,
      },
    };

    return sendSuccess(reply, detail, 'City builder detail retrieved');
  });

  // --- Partners (Read-Only) ---
  app.get('/partners', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const query = parseOrThrow(cityPartnersListQuerySchema, request.query ?? {});
    const { data, total } = await fetchPartnersInCity(city.id, query, true);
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
        filters: {
          search: query.search ?? null,
          category: query.category,
          status: query.status,
        },
      },
      'City partners retrieved',
    );
  });

  app.get('/partners/stats', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const rows = await db('partners as p')
      .join('partner_city_mappings as pcm', 'pcm.partner_id', 'p.id')
      .where('pcm.city_id', city.id)
      .where('pcm.status', 'active')
      .whereIn('p.status', ['approved', 'suspended'])
      .whereNull('p.deleted_at')
      .select('p.id', 'p.category', 'p.status');

    const by_category: Record<string, number> = {};
    const by_status: Record<string, number> = {};
    for (const r of rows) {
      by_category[String(r.category)] = (by_category[String(r.category)] ?? 0) + 1;
      by_status[String(r.status)] = (by_status[String(r.status)] ?? 0) + 1;
    }

    const [leadsCnt, bookingsCnt, commRow] = await Promise.all([
      db('leads')
        .where({ city_id: city.id })
        .whereNotNull('source_partner_id')
        .whereNull('deleted_at')
        .count('* as cnt')
        .first(),
      db('bookings as bk')
        .join('projects as p', 'p.id', 'bk.project_id')
        .where('p.city_id', city.id)
        .whereNotNull('bk.partner_id')
        .count('* as cnt')
        .first(),
      db('partner_commissions as pc')
        .join('bookings as bk', 'bk.id', 'pc.booking_id')
        .join('projects as p', 'p.id', 'bk.project_id')
        .where('p.city_id', city.id)
        .select(
          db.raw('COALESCE(SUM(pc.total_amount), 0)::numeric as earned'),
          db.raw("COALESCE(SUM(pc.total_amount) FILTER (WHERE pc.status = 'paid'), 0)::numeric as paid"),
        )
        .first(),
    ]);

    const earned = toNum(commRow?.earned);
    const paid = toNum(commRow?.paid);
    const stats: CityPartnersStatsResponse = {
      city_id: city.id,
      total_partners: by_status.approved ?? 0,
      by_category,
      by_status,
      total_leads_from_partners: toNum(leadsCnt?.cnt),
      total_bookings_from_partners: toNum(bookingsCnt?.cnt),
      total_commission_earned: earned,
      total_commission_paid: paid,
      total_commission_payable: Math.max(0, earned - paid),
    };
    return sendSuccess(reply, stats, 'City partners stats retrieved');
  });

  app.get('/partners/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { actorId, city } = await resolveCityScope(request);
    const query = parseOrThrow(cityPartnersListQuerySchema, {
      ...(request.query as Record<string, unknown> | undefined),
      page: 1,
      limit: 5000,
    });
    const { data } = await fetchPartnersInCity(city.id, query, false);
    const buffer = buildExcelBuffer(
      `Partners ${city.name}`,
      [
        'Partner Code',
        'Referral Code',
        'Name',
        'Category',
        'Mobile',
        'Email',
        'Status',
        'Own City Leads',
        'Own City Bookings',
        'Commission Earned',
        'Commission Paid',
        'Mapped Since',
      ],
      data.map((p) => [
        p.partner_code,
        p.referral_code ?? '—',
        p.name,
        p.category,
        p.mobile,
        p.email ?? '—',
        p.status,
        p.own_city_leads_count,
        p.own_city_bookings_count,
        p.own_city_commission_earned,
        p.own_city_commission_paid,
        p.city_mapped_since,
      ]),
    );

    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'report_export',
      entity_id: city.id,
      entity_label: `Partners_${city.name}`,
      city_id: city.id,
      action: 'export',
      old_value: null,
      new_value: { exported_count: data.length },
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });

    const dateStr = new Date().toISOString().slice(0, 10);
    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="Partners_${dateStr}.xls"`);
    return reply.send(buffer);
  });

  app.get('/partners/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const { id } = parseOrThrow(idParamSchema, request.params);

    const row = await db('partners as p')
      .join('partner_city_mappings as pcm', 'pcm.partner_id', 'p.id')
      .where('p.id', id)
      .where('pcm.city_id', city.id)
      .where('pcm.status', 'active')
      .whereIn('p.status', ['approved', 'suspended'])
      .whereNull('p.deleted_at')
      .select('p.*', 'pcm.status as city_mapping_status', 'pcm.created_at as city_mapped_since')
      .first();

    if (!row) {
      throw new NotFoundError('Partner not found in your city');
    }

    const [leadStats, bookingStats, commStats, recentLeads, recentBookings] = await Promise.all([
      db('leads')
        .where({ source_partner_id: id, city_id: city.id })
        .whereNull('deleted_at')
        .select(
          db.raw('COUNT(*)::int as total_leads'),
          db.raw("COUNT(*) FILTER (WHERE status NOT IN ('duplicate', 'invalid'))::int as approved_leads"),
          db.raw("COUNT(*) FILTER (WHERE status = 'duplicate')::int as duplicate_leads"),
          db.raw("COUNT(*) FILTER (WHERE status = 'invalid')::int as rejected_leads"),
        )
        .first(),
      db('bookings as bk')
        .join('projects as p', 'p.id', 'bk.project_id')
        .where('bk.partner_id', id)
        .where('p.city_id', city.id)
        .select(
          db.raw('COUNT(*)::int as total_bookings'),
          db.raw("COUNT(*) FILTER (WHERE bk.status = 'confirmed')::int as confirmed_bookings"),
          db.raw("COUNT(*) FILTER (WHERE bk.status = 'cancelled')::int as cancelled_bookings"),
          db.raw("COALESCE(SUM(bk.total_value) FILTER (WHERE bk.status = 'confirmed'), 0)::numeric as total_business_value"),
        )
        .first(),
      db('partner_commissions as pc')
        .join('bookings as bk', 'bk.id', 'pc.booking_id')
        .join('projects as p', 'p.id', 'bk.project_id')
        .where('pc.partner_id', id)
        .where('p.city_id', city.id)
        .select(
          db.raw('COALESCE(SUM(pc.total_amount), 0)::numeric as earned'),
          db.raw("COALESCE(SUM(pc.total_amount) FILTER (WHERE pc.status = 'paid'), 0)::numeric as paid"),
        )
        .first(),
      db('leads as l')
        .join('customers as cu', 'cu.id', 'l.customer_id')
        .leftJoin('projects as pr', 'pr.id', 'l.project_id')
        .where('l.source_partner_id', id)
        .where('l.city_id', city.id)
        .whereNull('l.deleted_at')
        .orderBy('l.created_at', 'desc')
        .limit(10)
        .select(
          'l.id',
          'l.lead_code',
          'l.status',
          'l.created_at',
          'cu.first_name',
          'cu.last_name',
          'pr.name as project_name',
        ),
      db('bookings as bk')
        .join('customers as cu', 'cu.id', 'bk.customer_id')
        .join('projects as pr', 'pr.id', 'bk.project_id')
        .leftJoin('units as u', 'u.id', 'bk.unit_id')
        .where('bk.partner_id', id)
        .where('pr.city_id', city.id)
        .orderBy('bk.created_at', 'desc')
        .limit(10)
        .select(
          'bk.id',
          'bk.booking_code',
          'bk.status',
          'bk.booking_date',
          'bk.total_value',
          'cu.first_name',
          'cu.last_name',
          'pr.name as project_name',
          'u.unit_number',
        ),
    ]);

    const earned = toNum(commStats?.earned);
    const paid = toNum(commStats?.paid);

    const detail: CityPartnerDetailRecord = {
      id: Number(row.id),
      partner_code: String(row.partner_code),
      referral_code: row.referral_code ? String(row.referral_code) : null,
      name: String(row.name),
      category: String(row.category),
      business_name: row.business_name ? String(row.business_name) : null,
      gstin: row.gstin ? String(row.gstin) : null,
      business_address: row.business_address ? String(row.business_address) : null,
      rera_agent_number: row.rera_agent_number ? String(row.rera_agent_number) : null,
      pan: row.pan ? String(row.pan) : null,
      pan_verified: Boolean(row.pan_verified),
      kyc_status: row.kyc_status ? String(row.kyc_status) : null,
      mobile: String(row.mobile ?? ''),
      email: row.email ? String(row.email) : null,
      mobile_verified: Boolean(row.mobile_verified),
      email_verified: Boolean(row.email_verified),
      bank_details: {
        bank_account_name: row.bank_account_name ? String(row.bank_account_name) : null,
        bank_account_number: maskBankAccount(
          row.bank_account_number ? String(row.bank_account_number) : null,
        ),
        bank_ifsc: row.bank_ifsc ? String(row.bank_ifsc) : null,
        bank_name: row.bank_name ? String(row.bank_name) : null,
        bank_verified: Boolean(row.bank_verified),
      },
      status: String(row.status),
      twofa_enabled: Boolean(row.twofa_enabled),
      last_login_at: row.last_login_at ? toIso(row.last_login_at) : null,
      approved_at: row.approved_at ? toIso(row.approved_at) : null,
      created_at: toIso(row.created_at),
      city_mapping: {
        city_id: city.id,
        city_name: city.name,
        status: String(row.city_mapping_status),
        mapped_since: toIso(row.city_mapped_since),
      },
      summary_own_city: {
        total_leads: toNum(leadStats?.total_leads),
        approved_leads: toNum(leadStats?.approved_leads),
        duplicate_leads: toNum(leadStats?.duplicate_leads),
        rejected_leads: toNum(leadStats?.rejected_leads),
        total_bookings: toNum(bookingStats?.total_bookings),
        confirmed_bookings: toNum(bookingStats?.confirmed_bookings),
        cancelled_bookings: toNum(bookingStats?.cancelled_bookings),
        total_business_value: toNum(bookingStats?.total_business_value),
        commission_earned: earned,
        commission_paid: paid,
        commission_payable: Math.max(0, earned - paid),
        commission_clawback: 0,
      },
      recent_leads_own_city: recentLeads.map((l) => ({
        id: Number(l.id),
        lead_code: String(l.lead_code),
        customer_name: `${String(l.first_name ?? '')} ${String(l.last_name ?? '')}`.trim(),
        project_name: l.project_name ? String(l.project_name) : null,
        status: String(l.status),
        created_at: toIso(l.created_at),
      })),
      recent_bookings_own_city: recentBookings.map((b) => ({
        id: Number(b.id),
        booking_code: String(b.booking_code),
        customer_name: `${String(b.first_name ?? '')} ${String(b.last_name ?? '')}`.trim(),
        project_name: b.project_name ? String(b.project_name) : null,
        unit_number: b.unit_number ? String(b.unit_number) : null,
        status: String(b.status),
        booking_date: String(b.booking_date).slice(0, 10),
        total_value: b.total_value !== null ? Number(b.total_value) : null,
      })),
      actions_available: {
        can_edit: false,
        can_approve: false,
        can_reject: false,
        can_suspend: false,
        can_deactivate: false,
        can_change_city_mapping: false,
        can_impersonate: false,
      },
    };

    return sendSuccess(reply, detail, 'City partner detail retrieved');
  });
}
