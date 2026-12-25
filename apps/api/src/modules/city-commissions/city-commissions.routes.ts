import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type {
  CityBuilderCommissionListItem,
  CityBuilderCommissionsStats,
  CityCampaignBonusItem,
  CityCommissionRuleListItem,
  CityPartnerCommissionListItem,
  CityPartnerCommissionsStats,
  CityQuarterlyTrueUpItem,
} from '@real-estate/shared';
import {
  cityBuilderCommissionsQuerySchema,
  cityCampaignBonusesQuerySchema,
  cityCommissionRulesQuerySchema,
  cityPartnerCommissionsQuerySchema,
  cityTrueUpsQuerySchema,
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

export async function cityCommissionsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('city_admin')];

  // --- 1. Commission Rules (Own City, Read-Only) ---
  app.get('/commission-rules', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const query = parseOrThrow(cityCommissionRulesQuerySchema, request.query ?? {});

    const qb = db('commission_rules as cr')
      .join('projects as p', 'p.id', 'cr.project_id')
      .where('p.city_id', city.id)
      .whereNull('p.deleted_at');

    if (query.project_id) qb.where('cr.project_id', query.project_id);
    if (query.partner_category !== 'all') qb.where('cr.partner_category', query.partner_category);
    if (query.evaluation_period !== 'all') qb.where('cr.evaluation_period', query.evaluation_period);
    if (query.status === 'active') qb.where('cr.is_active', true);
    else if (query.status === 'inactive') qb.where('cr.is_active', false);
    if (query.search) {
      const term = `%${query.search}%`;
      qb.where((sub) => {
        sub.whereILike('cr.rule_name', term).orWhereILike('cr.rule_code', term).orWhereILike('p.name', term);
      });
    }

    const total = toNum((await qb.clone().count('* as cnt').first())?.cnt);
    const offset = (query.page - 1) * query.limit;
    const rows = await qb
      .orderBy('cr.created_at', 'desc')
      .limit(query.limit)
      .offset(offset)
      .select('cr.*', 'p.name as project_name', 'p.project_code');

    const ruleIds = rows.map((r) => Number(r.id));
    const slabRows = ruleIds.length
      ? await db('commission_slabs').whereIn('commission_rule_id', ruleIds).orderBy('min_units', 'asc')
      : [];
    const slabMap = new Map<number, Array<Record<string, unknown>>>();
    for (const s of slabRows) {
      const rid = Number(s.commission_rule_id);
      const list = slabMap.get(rid) ?? [];
      list.push(s);
      slabMap.set(rid, list);
    }

    const data: CityCommissionRuleListItem[] = rows.map((r) => {
      const slabs = slabMap.get(Number(r.id)) ?? [];
      return {
        id: Number(r.id),
        rule_code: String(r.rule_code),
        rule_name: String(r.rule_name ?? r.rule_code),
        project: {
          id: Number(r.project_id),
          name: String(r.project_name),
          project_code: String(r.project_code),
        },
        partner_category: String(r.partner_category),
        commission_base_type: String(r.commission_base_type ?? r.commission_base ?? 'agreement_value'),
        evaluation_period: String(r.evaluation_period ?? r.slab_period ?? 'monthly'),
        slab_calculation_type: String(r.slab_calculation_type ?? 'all_units'),
        effective_from: String(r.effective_from).slice(0, 10),
        effective_to: r.effective_to ? String(r.effective_to).slice(0, 10) : null,
        is_active: Boolean(r.is_active),
        slabs_count: slabs.length,
        slabs_preview: slabs.slice(0, 2).map((s) => ({
          min_units: toNum(s.min_units),
          max_units: s.max_units !== null ? toNum(s.max_units) : null,
          rate_percent: toNum(s.rate_percent),
          flat_bonus_amount: toNum(s.bonus_amount),
          extra_rate_percent: 0,
        })),
        created_at: toIso(r.created_at),
        updated_at: toIso(r.updated_at),
      };
    });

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
      },
      'Commission rules retrieved',
    );
  });

  app.get('/commission-rules/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { actorId, city } = await resolveCityScope(request);
    const rows = await db('commission_rules as cr')
      .join('projects as p', 'p.id', 'cr.project_id')
      .where('p.city_id', city.id)
      .orderBy('cr.created_at', 'desc')
      .select('cr.*', 'p.name as project_name');

    const buffer = buildExcelBuffer(
      `Commission Rules ${city.name}`,
      ['Rule Code', 'Rule Name', 'Project', 'Category', 'Period', 'Effective From', 'Effective To', 'Active'],
      rows.map((r) => [
        r.rule_code,
        r.rule_name ?? r.rule_code,
        r.project_name,
        r.partner_category,
        r.evaluation_period ?? r.slab_period,
        String(r.effective_from).slice(0, 10),
        r.effective_to ? String(r.effective_to).slice(0, 10) : '—',
        r.is_active ? 'Yes' : 'No',
      ]),
    );

    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'report_export',
      entity_id: city.id,
      entity_label: `CommissionRules_${city.name}`,
      city_id: city.id,
      action: 'export',
      old_value: null,
      new_value: { exported_count: rows.length },
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });

    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="CommissionRules_${new Date().toISOString().slice(0, 10)}.xls"`);
    return reply.send(buffer);
  });

  app.get('/commission-rules/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const { id } = parseOrThrow(idParamSchema, request.params);

    const row = await db('commission_rules as cr')
      .join('projects as p', 'p.id', 'cr.project_id')
      .join('builders as b', 'b.id', 'p.builder_id')
      .where('cr.id', id)
      .where('p.city_id', city.id)
      .select('cr.*', 'p.project_code', 'p.name as project_name', 'b.id as builder_id', 'b.name as builder_name')
      .first();

    if (!row) throw new NotFoundError('Commission rule not found in your city');

    const [slabs, campaigns, statsRow] = await Promise.all([
      db('commission_slabs').where({ commission_rule_id: id }).orderBy('min_units', 'asc'),
      db('campaign_bonuses')
        .where({ is_active: true })
        .where((sub) => sub.whereNull('project_id').orWhere('project_id', row.project_id)),
      db('partner_commissions')
        .where({ commission_rule_id: id })
        .select(
          db.raw('COUNT(*)::int as calculated_commissions'),
          db.raw('COALESCE(SUM(total_amount), 0)::numeric as total_commission_amount'),
        )
        .first(),
    ]);

    return sendSuccess(
      reply,
      {
        id: Number(row.id),
        rule_code: String(row.rule_code),
        rule_name: String(row.rule_name ?? row.rule_code),
        project: {
          id: Number(row.project_id),
          project_code: String(row.project_code),
          name: String(row.project_name),
          city,
          builder: { id: Number(row.builder_id), name: String(row.builder_name) },
        },
        partner_category: String(row.partner_category),
        commission_base_type: String(row.commission_base_type ?? row.commission_base ?? 'agreement_value'),
        custom_commission_base: row.custom_commission_base ? Number(row.custom_commission_base) : null,
        evaluation_period: String(row.evaluation_period ?? row.slab_period ?? 'monthly'),
        slab_calculation_type: String(row.slab_calculation_type ?? 'all_units'),
        effective_from: String(row.effective_from).slice(0, 10),
        effective_to: row.effective_to ? String(row.effective_to).slice(0, 10) : null,
        is_active: Boolean(row.is_active),
        notes: row.notes ? String(row.notes) : null,
        slabs: slabs.map((s) => ({
          id: Number(s.id),
          min_units: toNum(s.min_units),
          max_units: s.max_units !== null ? toNum(s.max_units) : null,
          rate_percent: toNum(s.rate_percent),
          flat_bonus_amount: toNum(s.bonus_amount),
          extra_rate_percent: 0,
        })),
        applicable_campaigns: campaigns.map((c) => ({
          id: Number(c.id),
          campaign_code: String(c.campaign_code),
          name: String(c.name),
          bonus_type: String(c.bonus_type),
          bonus_value: toNum(c.bonus_value),
          applicability: String(c.applicability),
          min_units: toNum(c.min_units),
          start_date: String(c.start_date).slice(0, 10),
          end_date: String(c.end_date).slice(0, 10),
        })),
        stats: {
          active_bookings_count: toNum(statsRow?.calculated_commissions),
          calculated_commissions: toNum(statsRow?.calculated_commissions),
          total_commission_amount: toNum(statsRow?.total_commission_amount),
        },
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
        actions_available: {
          can_edit: false,
          can_deactivate: false,
          can_delete: false,
          can_clone: false,
          can_simulate: true,
        },
      },
      'Commission rule retrieved',
    );
  });

  // --- 2. Builder Commissions (Own City, Read-Only) ---
  app.get('/builder-commissions', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const query = parseOrThrow(cityBuilderCommissionsQuerySchema, request.query ?? {});

    const qb = db('builder_commissions as bc')
      .join('builders as b', 'b.id', 'bc.builder_id')
      .join('projects as p', 'p.id', 'bc.project_id')
      .join('bookings as bk', 'bk.id', 'bc.booking_id')
      .leftJoin('users as u', 'u.id', 'bc.entry_by')
      .where('p.city_id', city.id);

    if (query.builder_id) qb.where('bc.builder_id', query.builder_id);
    if (query.project_id) qb.where('bc.project_id', query.project_id);
    if (query.status !== 'all') qb.where('bc.status', query.status);
    if (query.date_from) qb.where('bc.received_date', '>=', query.date_from);
    if (query.date_to) qb.where('bc.received_date', '<=', query.date_to);
    if (query.search) {
      const term = `%${query.search}%`;
      qb.where((sub) => {
        sub.whereILike('bk.booking_code', term).orWhereILike('b.name', term).orWhereILike('p.name', term);
      });
    }

    const total = toNum((await qb.clone().count('* as cnt').first())?.cnt);
    const offset = (query.page - 1) * query.limit;
    const rows = await qb
      .orderBy('bc.created_at', 'desc')
      .limit(query.limit)
      .offset(offset)
      .select(
        'bc.*',
        'b.builder_code',
        'b.name as builder_name',
        'p.project_code',
        'p.name as project_name',
        'bk.booking_code',
        'bk.agreement_value',
        'u.first_name as entry_first',
        'u.last_name as entry_last',
      );

    const data: CityBuilderCommissionListItem[] = rows.map((r) => ({
      id: Number(r.id),
      builder: {
        id: Number(r.builder_id),
        builder_code: String(r.builder_code),
        name: String(r.builder_name),
      },
      project: {
        id: Number(r.project_id),
        name: String(r.project_name),
        project_code: String(r.project_code),
      },
      booking: {
        id: Number(r.booking_id),
        booking_code: String(r.booking_code),
        agreement_value: toNum(r.agreement_value),
      },
      builder_commission_percent: toNum(r.builder_commission_percent),
      expected_amount: toNum(r.expected_amount),
      received_amount: toNum(r.received_amount),
      tds_deducted: toNum(r.tds_deducted),
      received_date: r.received_date ? String(r.received_date).slice(0, 10) : null,
      payment_reference: r.payment_reference ? String(r.payment_reference) : null,
      status: String(r.status),
      entry_by: r.entry_by
        ? { id: Number(r.entry_by), name: `${String(r.entry_first ?? '')} ${String(r.entry_last ?? '')}`.trim() }
        : null,
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
    }));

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
      },
      'Builder commissions retrieved',
    );
  });

  app.get('/builder-commissions/stats', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const rows = await db('builder_commissions as bc')
      .join('projects as p', 'p.id', 'bc.project_id')
      .where('p.city_id', city.id)
      .select('bc.status', 'bc.expected_amount', 'bc.received_amount');

    const by_status: Record<string, number> = { pending: 0, partial: 0, received: 0, reversed: 0 };
    let total_expected = 0;
    let total_received = 0;
    for (const r of rows) {
      const s = String(r.status);
      by_status[s] = (by_status[s] ?? 0) + 1;
      total_expected += toNum(r.expected_amount);
      total_received += toNum(r.received_amount);
    }

    const stats: CityBuilderCommissionsStats = {
      city_id: city.id,
      total_builder_commissions: rows.length,
      by_status,
      total_expected,
      total_received,
      total_pending: Math.max(0, total_expected - total_received),
      total_tds_deducted: 0,
    };
    return sendSuccess(reply, stats, 'Builder commissions stats retrieved');
  });

  app.get('/builder-commissions/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { actorId, city } = await resolveCityScope(request);
    const rows = await db('builder_commissions as bc')
      .join('builders as b', 'b.id', 'bc.builder_id')
      .join('projects as p', 'p.id', 'bc.project_id')
      .join('bookings as bk', 'bk.id', 'bc.booking_id')
      .where('p.city_id', city.id)
      .orderBy('bc.created_at', 'desc')
      .select('bc.*', 'b.name as builder_name', 'p.name as project_name', 'bk.booking_code');

    const buffer = buildExcelBuffer(
      `Builder Commissions ${city.name}`,
      ['Booking', 'Builder', 'Project', 'Expected', 'Received', 'Status', 'Received Date'],
      rows.map((r) => [
        r.booking_code,
        r.builder_name,
        r.project_name,
        r.expected_amount,
        r.received_amount,
        r.status,
        r.received_date ? String(r.received_date).slice(0, 10) : '—',
      ]),
    );

    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'report_export',
      entity_id: city.id,
      entity_label: `BuilderCommissions_${city.name}`,
      city_id: city.id,
      action: 'export',
      old_value: null,
      new_value: { exported_count: rows.length },
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });

    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="BuilderCommissions_${new Date().toISOString().slice(0, 10)}.xls"`);
    return reply.send(buffer);
  });

  app.get('/builder-commissions/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const { id } = parseOrThrow(idParamSchema, request.params);
    const row = await db('builder_commissions as bc')
      .join('builders as b', 'b.id', 'bc.builder_id')
      .join('projects as p', 'p.id', 'bc.project_id')
      .join('bookings as bk', 'bk.id', 'bc.booking_id')
      .where('bc.id', id)
      .where('p.city_id', city.id)
      .select(
        'bc.*',
        'b.builder_code',
        'b.name as builder_name',
        'p.project_code',
        'p.name as project_name',
        'bk.booking_code',
        'bk.status as booking_status',
        'bk.booking_date',
        'bk.agreement_value',
      )
      .first();

    if (!row) throw new NotFoundError('Builder commission not found in your city');

    return sendSuccess(
      reply,
      {
        id: Number(row.id),
        builder: { id: Number(row.builder_id), builder_code: String(row.builder_code), name: String(row.builder_name) },
        project: { id: Number(row.project_id), project_code: String(row.project_code), name: String(row.project_name), city },
        booking: {
          id: Number(row.booking_id),
          booking_code: String(row.booking_code),
          status: String(row.booking_status),
          booking_date: String(row.booking_date).slice(0, 10),
          agreement_value: toNum(row.agreement_value),
        },
        calculation: {
          builder_commission_percent: toNum(row.builder_commission_percent),
          base_amount: toNum(row.agreement_value),
          expected_amount: toNum(row.expected_amount),
        },
        receipt: {
          received_amount: toNum(row.received_amount),
          tds_deducted: toNum(row.tds_deducted),
          net_received: Math.max(0, toNum(row.received_amount) - toNum(row.tds_deducted)),
          received_date: row.received_date ? String(row.received_date).slice(0, 10) : null,
          payment_reference: row.payment_reference ? String(row.payment_reference) : null,
        },
        status: String(row.status),
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
        actions_available: {
          can_edit: false,
          can_reverse: false,
          can_enter_received: false,
          can_view_booking: true,
        },
      },
      'Builder commission retrieved',
    );
  });

  // --- 3. Partner Commissions (Own City, Read-Only) ---
  app.get('/partner-commissions', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const query = parseOrThrow(cityPartnerCommissionsQuerySchema, request.query ?? {});

    const qb = db('partner_commissions as pc')
      .join('partners as pt', 'pt.id', 'pc.partner_id')
      .join('bookings as bk', 'bk.id', 'pc.booking_id')
      .join('projects as p', 'p.id', 'bk.project_id')
      .leftJoin('commission_rules as cr', 'cr.id', 'pc.commission_rule_id')
      .where('p.city_id', city.id);

    if (query.partner_id) qb.where('pc.partner_id', query.partner_id);
    if (query.project_id) qb.where('bk.project_id', query.project_id);
    if (query.status !== 'all') qb.where('pc.status', query.status);
    if (query.date_from) qb.where('pc.created_at', '>=', `${query.date_from}T00:00:00.000Z`);
    if (query.date_to) qb.where('pc.created_at', '<=', `${query.date_to}T23:59:59.999Z`);
    if (query.search) {
      const term = `%${query.search}%`;
      qb.where((sub) => {
        sub.whereILike('bk.booking_code', term).orWhereILike('pt.name', term).orWhereILike('p.name', term);
      });
    }

    const total = toNum((await qb.clone().count('* as cnt').first())?.cnt);
    const offset = (query.page - 1) * query.limit;
    const rows = await qb
      .orderBy('pc.created_at', 'desc')
      .limit(query.limit)
      .offset(offset)
      .select(
        'pc.*',
        'pt.partner_code',
        'pt.name as partner_name',
        'pt.category as partner_category',
        'p.id as project_id',
        'p.name as project_name',
        'bk.booking_code',
        'bk.agreement_value',
        'cr.rule_code',
      );

    const data: CityPartnerCommissionListItem[] = rows.map((r) => ({
      id: Number(r.id),
      partner: {
        id: Number(r.partner_id),
        partner_code: String(r.partner_code),
        name: String(r.partner_name),
        category: String(r.partner_category),
      },
      project: { id: Number(r.project_id), name: String(r.project_name) },
      booking: {
        id: Number(r.booking_id),
        booking_code: String(r.booking_code),
        agreement_value: toNum(r.agreement_value),
      },
      commission_rule: {
        id: Number(r.commission_rule_id),
        rule_code: String(r.rule_code ?? '—'),
      },
      base_amount: toNum(r.base_amount),
      applicable_rate: toNum(r.applicable_rate),
      base_commission_amount: toNum(r.calculated_amount),
      flat_bonus_amount: toNum(r.bonus_amount),
      extra_rate_bonus_amount: 0,
      campaign_bonus_amount: 0,
      total_amount: toNum(r.total_amount),
      status: String(r.status),
      calculated_at: toIso(r.created_at),
      payable_at: r.status === 'payable' || r.status === 'paid' ? toIso(r.updated_at) : null,
      paid_at: r.status === 'paid' ? toIso(r.updated_at) : null,
      created_at: toIso(r.created_at),
    }));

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
      },
      'Partner commissions retrieved',
    );
  });

  app.get('/partner-commissions/stats', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const rows = await db('partner_commissions as pc')
      .join('bookings as bk', 'bk.id', 'pc.booking_id')
      .join('projects as p', 'p.id', 'bk.project_id')
      .where('p.city_id', city.id)
      .select('pc.status', 'pc.total_amount');

    const by_status: Record<string, number> = {
      calculated: 0,
      payable: 0,
      paid: 0,
      reversed: 0,
      clawback_pending: 0,
    };
    let total_calculated = 0;
    let total_payable = 0;
    let total_paid = 0;
    let total_clawback_pending = 0;

    for (const r of rows) {
      const s = String(r.status);
      const amt = toNum(r.total_amount);
      by_status[s] = (by_status[s] ?? 0) + 1;
      total_calculated += amt;
      if (s === 'payable') total_payable += amt;
      if (s === 'paid') total_paid += amt;
      if (s === 'clawback_pending') total_clawback_pending += amt;
    }

    const stats: CityPartnerCommissionsStats = {
      city_id: city.id,
      total_partner_commissions: rows.length,
      by_status,
      total_calculated,
      total_payable,
      total_paid,
      total_clawback_pending,
    };
    return sendSuccess(reply, stats, 'Partner commissions stats retrieved');
  });

  app.get('/partner-commissions/export', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { actorId, city } = await resolveCityScope(request);
    const rows = await db('partner_commissions as pc')
      .join('partners as pt', 'pt.id', 'pc.partner_id')
      .join('bookings as bk', 'bk.id', 'pc.booking_id')
      .join('projects as p', 'p.id', 'bk.project_id')
      .where('p.city_id', city.id)
      .orderBy('pc.created_at', 'desc')
      .select('pc.*', 'pt.name as partner_name', 'p.name as project_name', 'bk.booking_code');

    const buffer = buildExcelBuffer(
      `Partner Commissions ${city.name}`,
      ['Booking', 'Partner', 'Project', 'Base Amount', 'Rate %', 'Total Amount', 'Status', 'Created At'],
      rows.map((r) => [
        r.booking_code,
        r.partner_name,
        r.project_name,
        r.base_amount,
        r.applicable_rate,
        r.total_amount,
        r.status,
        toIso(r.created_at),
      ]),
    );

    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'report_export',
      entity_id: city.id,
      entity_label: `PartnerCommissions_${city.name}`,
      city_id: city.id,
      action: 'export',
      old_value: null,
      new_value: { exported_count: rows.length },
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });

    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="PartnerCommissions_${new Date().toISOString().slice(0, 10)}.xls"`);
    return reply.send(buffer);
  });

  app.get('/partner-commissions/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const { id } = parseOrThrow(idParamSchema, request.params);

    const row = await db('partner_commissions as pc')
      .join('partners as pt', 'pt.id', 'pc.partner_id')
      .join('bookings as bk', 'bk.id', 'pc.booking_id')
      .join('projects as p', 'p.id', 'bk.project_id')
      .where('pc.id', id)
      .where('p.city_id', city.id)
      .select(
        'pc.*',
        'pt.partner_code',
        'pt.referral_code',
        'pt.name as partner_name',
        'pt.category as partner_category',
        'p.id as project_id',
        'p.project_code',
        'p.name as project_name',
        'bk.booking_code',
        'bk.booking_date',
        'bk.agreement_value',
      )
      .first();

    if (!row) throw new NotFoundError('Partner commission not found in your city');

    const ledgerRows = await db('partner_commission_ledger')
      .where({ booking_id: row.booking_id, partner_id: row.partner_id })
      .orderBy('created_at', 'asc');

    return sendSuccess(
      reply,
      {
        id: Number(row.id),
        partner: {
          id: Number(row.partner_id),
          partner_code: String(row.partner_code),
          referral_code: row.referral_code ? String(row.referral_code) : null,
          name: String(row.partner_name),
          category: String(row.partner_category),
        },
        project: { id: Number(row.project_id), project_code: String(row.project_code), name: String(row.project_name), city },
        booking: {
          id: Number(row.booking_id),
          booking_code: String(row.booking_code),
          booking_date: String(row.booking_date).slice(0, 10),
          agreement_value: toNum(row.agreement_value),
        },
        calculation_snapshot: row.calculation_snapshot ?? {},
        status: String(row.status),
        calculated_at: toIso(row.created_at),
        ledger_entries: ledgerRows.map((l) => ({
          id: Number(l.id),
          entry_type: String(l.entry_type),
          entry_date: String(l.entry_date).slice(0, 10),
          amount: toNum(l.amount),
          rate_applied: l.rate_applied !== null ? toNum(l.rate_applied) : null,
          notes: l.notes ? String(l.notes) : null,
        })),
        actions_available: {
          can_edit: false,
          can_approve: false,
          can_payout: false,
          can_clawback: false,
          can_view_booking: true,
          can_view_partner: true,
        },
      },
      'Partner commission retrieved',
    );
  });

  // --- 4. Quarterly True-Ups & Campaign Bonuses (Own City, Read-Only) ---
  app.get('/quarterly-true-ups', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const query = parseOrThrow(cityTrueUpsQuerySchema, request.query ?? {});

    const qb = db('quarterly_true_ups as tu')
      .join('partners as pt', 'pt.id', 'tu.partner_id')
      .join('commission_rules as cr', 'cr.id', 'tu.commission_rule_id')
      .join('projects as p', 'p.id', 'cr.project_id')
      .where('p.city_id', city.id);

    if (query.partner_id) qb.where('tu.partner_id', query.partner_id);
    if (query.project_id) qb.where('cr.project_id', query.project_id);
    if (query.period_year) qb.where('tu.period_year', query.period_year);
    if (query.period_quarter) qb.where('tu.period_quarter', query.period_quarter);
    if (query.status !== 'all') qb.where('tu.status', query.status);

    const total = toNum((await qb.clone().count('* as cnt').first())?.cnt);
    const offset = (query.page - 1) * query.limit;
    const rows = await qb
      .orderBy('tu.created_at', 'desc')
      .limit(query.limit)
      .offset(offset)
      .select('tu.*', 'pt.name as partner_name', 'cr.rule_code', 'cr.rule_name');

    const data: CityQuarterlyTrueUpItem[] = rows.map((r) => ({
      id: Number(r.id),
      partner: { id: Number(r.partner_id), name: String(r.partner_name) },
      commission_rule: {
        id: Number(r.commission_rule_id),
        rule_code: String(r.rule_code),
        rule_name: String(r.rule_name ?? r.rule_code),
      },
      period: { year: toNum(r.period_year), quarter: toNum(r.period_quarter) },
      total_units: toNum(r.total_units),
      aggregate_base: toNum(r.aggregate_base),
      base_commission_due: toNum(r.base_commission_due),
      flat_bonus_due: toNum(r.flat_bonus_due),
      extra_rate_bonus_due: toNum(r.extra_rate_bonus_due),
      campaign_bonuses_due: toNum(r.campaign_bonuses_due),
      total_commission_due: toNum(r.total_commission_due),
      advances_paid: toNum(r.advances_paid),
      delta_amount: toNum(r.delta_amount),
      status: String(r.status),
      calculated_at: toIso(r.created_at),
      paid_at: r.paid_at ? toIso(r.paid_at) : null,
    }));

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
      },
      'Quarterly true-ups retrieved',
    );
  });

  app.get('/quarterly-true-ups/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const { id } = parseOrThrow(idParamSchema, request.params);

    const row = await db('quarterly_true_ups as tu')
      .join('partners as pt', 'pt.id', 'tu.partner_id')
      .join('commission_rules as cr', 'cr.id', 'tu.commission_rule_id')
      .join('projects as p', 'p.id', 'cr.project_id')
      .where('tu.id', id)
      .where('p.city_id', city.id)
      .select('tu.*', 'pt.partner_code', 'pt.name as partner_name', 'cr.rule_code', 'cr.rule_name')
      .first();

    if (!row) throw new NotFoundError('Quarterly true-up not found in your city');

    return sendSuccess(
      reply,
      {
        id: Number(row.id),
        partner: { id: Number(row.partner_id), partner_code: String(row.partner_code), name: String(row.partner_name) },
        commission_rule: {
          id: Number(row.commission_rule_id),
          rule_code: String(row.rule_code),
          rule_name: String(row.rule_name ?? row.rule_code),
        },
        period: { year: toNum(row.period_year), quarter: toNum(row.period_quarter) },
        calculation: {
          total_units: toNum(row.total_units),
          aggregate_base: toNum(row.aggregate_base),
          components: {
            base_commission_due: toNum(row.base_commission_due),
            flat_bonus_due: toNum(row.flat_bonus_due),
            extra_rate_bonus_due: toNum(row.extra_rate_bonus_due),
            campaign_bonuses_due: toNum(row.campaign_bonuses_due),
            total_commission_due: toNum(row.total_commission_due),
          },
          advances_paid: toNum(row.advances_paid),
          delta_amount: toNum(row.delta_amount),
        },
        status: String(row.status),
        calculated_at: toIso(row.created_at),
        paid_at: row.paid_at ? toIso(row.paid_at) : null,
        actions_available: { can_edit: false, can_reverse: false, can_view_partner: true },
      },
      'Quarterly true-up retrieved',
    );
  });

  app.get('/campaign-bonuses', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const query = parseOrThrow(cityCampaignBonusesQuerySchema, request.query ?? {});

    const qb = db('campaign_bonuses as cb')
      .leftJoin('projects as p', 'p.id', 'cb.project_id')
      .where((sub) => sub.whereNull('cb.project_id').orWhere('p.city_id', city.id));

    if (query.project_id) qb.where('cb.project_id', query.project_id);
    if (query.bonus_type !== 'all') qb.where('cb.bonus_type', query.bonus_type);
    if (query.applicability !== 'all') qb.where('cb.applicability', query.applicability);
    if (query.is_active === 'true') qb.where('cb.is_active', true);
    else if (query.is_active === 'false') qb.where('cb.is_active', false);
    if (query.search) {
      const term = `%${query.search}%`;
      qb.where((sub) => sub.whereILike('cb.name', term).orWhereILike('cb.campaign_code', term));
    }

    const total = toNum((await qb.clone().count('* as cnt').first())?.cnt);
    const offset = (query.page - 1) * query.limit;
    const rows = await qb
      .orderBy('cb.created_at', 'desc')
      .limit(query.limit)
      .offset(offset)
      .select('cb.*', 'p.name as project_name');

    const data: CityCampaignBonusItem[] = rows.map((r) => ({
      id: Number(r.id),
      campaign_code: String(r.campaign_code),
      name: String(r.name),
      description: r.description ? String(r.description) : null,
      start_date: String(r.start_date).slice(0, 10),
      end_date: String(r.end_date).slice(0, 10),
      project: r.project_id ? { id: Number(r.project_id), name: String(r.project_name) } : null,
      partner_category: r.partner_category ? String(r.partner_category) : null,
      property_type: r.property_type ? String(r.property_type) : null,
      min_units: toNum(r.min_units),
      bonus_type: String(r.bonus_type),
      bonus_value: toNum(r.bonus_value),
      applicability: String(r.applicability),
      is_active: Boolean(r.is_active),
      created_at: toIso(r.created_at),
    }));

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
      },
      'Campaign bonuses retrieved',
    );
  });

  app.get('/campaign-bonuses/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { city } = await resolveCityScope(request);
    const { id } = parseOrThrow(idParamSchema, request.params);

    const row = await db('campaign_bonuses as cb')
      .leftJoin('projects as p', 'p.id', 'cb.project_id')
      .where('cb.id', id)
      .where((sub) => sub.whereNull('cb.project_id').orWhere('p.city_id', city.id))
      .select('cb.*', 'p.project_code', 'p.name as project_name')
      .first();

    if (!row) throw new NotFoundError('Campaign bonus not found for your city');

    return sendSuccess(
      reply,
      {
        id: Number(row.id),
        campaign_code: String(row.campaign_code),
        name: String(row.name),
        description: row.description ? String(row.description) : null,
        start_date: String(row.start_date).slice(0, 10),
        end_date: String(row.end_date).slice(0, 10),
        project: row.project_id
          ? { id: Number(row.project_id), project_code: String(row.project_code), name: String(row.project_name), city }
          : null,
        partner_category: row.partner_category ? String(row.partner_category) : null,
        property_type: row.property_type ? String(row.property_type) : null,
        min_units: toNum(row.min_units),
        bonus_type: String(row.bonus_type),
        bonus_value: toNum(row.bonus_value),
        applicability: String(row.applicability),
        is_active: Boolean(row.is_active),
        actions_available: { can_edit: false, can_deactivate: false },
      },
      'Campaign bonus retrieved',
    );
  });
}
