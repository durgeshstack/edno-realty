import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates } from '../../core/email/index.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
import { generateCommissionsForConfirmedBooking } from './booking-commission-generator.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });
const docParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  docId: z.coerce.number().int().positive(),
});

const createBookingSchema = z.object({
  lead_id: z.coerce.number().int().positive(),
  project_id: z.coerce.number().int().positive(),
  unit_id: z.coerce.number().int().positive(),
  partner_id: z.coerce.number().int().positive().nullable().optional().default(null),
  booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  booking_amount: z.coerce.number().nonnegative(),
  total_value: z.coerce.number().nonnegative(),
  agreement_value: z.coerce.number().nonnegative(),
  sales_exec_id: z.coerce.number().int().positive().nullable().optional().default(null),
  call_center_exec_id: z.coerce.number().int().positive().nullable().optional().default(null),
  notes: z.string().trim().max(2000).optional().default(''),
});

const editBookingSchema = z.object({
  booking_amount: z.coerce.number().nonnegative(),
  agreement_value: z.coerce.number().nonnegative(),
  notes: z.string().trim().max(2000).optional().default(''),
  call_center_exec_id: z.coerce.number().int().positive().nullable().optional().default(null),
});

const notesOnlySchema = z.object({
  notes: z.string().trim().max(2000).optional(),
});

const reasonSchema = z.object({
  reason: z.string().trim().min(3).max(2000),
});

const cancelSchema = z.object({
  category: z.enum([
    'customer_backed_out',
    'payment_failed',
    'found_other_property',
    'builder_issue',
    'price_disagreement',
    'other',
  ]),
  reason: z.string().trim().min(3).max(2000),
});

const docSchema = z.object({
  doc_type: z.enum(['booking_form', 'payment_receipt', 'id_proof', 'agreement', 'other']),
  file_name: z.string().trim().min(1).max(255),
});

function getActorId(request: FastifyRequest): number | null {
  return request.authUser ? Number(request.authUser.sub) || null : null;
}

function getActorName(request: FastifyRequest): string {
  return request.authUser?.email ?? 'Super Admin';
}

async function resolveCityScope(request: FastifyRequest): Promise<number | null> {
  if (request.authUser?.role !== 'city_admin') {
    return null;
  }
  const actorId = getActorId(request);
  if (!actorId) {
    throw new ForbiddenError('City Admin identity required');
  }
  const row = await db('users as u')
    .join('cities as c', 'c.id', 'u.city_id')
    .where('u.id', actorId)
    .where('u.role_slug', 'city_admin')
    .where('u.status', 'active')
    .whereNull('u.deleted_at')
    .where('c.status', 'active')
    .whereNull('c.deleted_at')
    .select('c.id')
    .first();
  if (!row) {
    throw new ForbiddenError('City Admin must be assigned to an active city');
  }
  return Number(row.id);
}

async function assertBookingCityScope(
  bookingId: number,
  cityId: number | null,
): Promise<void> {
  if (cityId === null) return;
  const row = await db('bookings as bk')
    .join('projects as p', 'p.id', 'bk.project_id')
    .where('bk.id', bookingId)
    .select('p.city_id')
    .first();
  if (!row) {
    throw new NotFoundError('Booking not found');
  }
  if (Number(row.city_id) !== cityId) {
    throw new ForbiddenError('Cannot access booking outside your city');
  }
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildBookingsExcelXml(bookings: Array<Record<string, unknown>>): Buffer {
  const headers = [
    'Booking Code',
    'Customer',
    'Project',
    'Unit',
    'Partner',
    'Booking Amount',
    'Total Value',
    'Agreement Value',
    'Status',
    'Booking Date',
    'Builder Confirmed At',
    'CRM Verified At',
    'Confirmed At',
    'Cancelled At',
    'Cancellation Reason',
  ];
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const dataXml = bookings
    .map((b) => {
      const cust = (b.customer as Record<string, unknown>) ?? {};
      const proj = (b.project as Record<string, unknown>) ?? {};
      const unit = (b.unit as Record<string, unknown>) ?? {};
      const partner = (b.partner as Record<string, unknown> | null) ?? null;
      const cells = [
        b.booking_code,
        cust.name ?? '—',
        proj.name ?? '—',
        unit.unit_number ?? '—',
        partner?.name ?? 'Direct',
        b.booking_amount ?? 0,
        b.total_value ?? 0,
        b.agreement_value ?? 0,
        b.status ?? '—',
        b.booking_date ?? '—',
        b.builder_confirmed_at ?? '—',
        b.crm_verified_at ?? '—',
        b.confirmed_at ?? '—',
        b.cancelled_at ?? '—',
        b.cancellation_reason ?? '—',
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
<Worksheet ss:Name="Bookings"><Table><Row>${headerXml}</Row>${dataXml}</Table></Worksheet>
</Workbook>`;

  return Buffer.from(xml, 'utf8');
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

function toDateStr(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? '').slice(0, 10);
}

async function invalidateDashboard(): Promise<void> {
  try {
    await cacheInvalidatePattern('dashboard:super_admin:*');
  } catch (err) {
    logger.warn({ err }, 'Failed to invalidate dashboard cache after booking change');
  }
}

async function listBookingsPayload(cityId: number | null = null) {
  const bookingsQuery = db('bookings as bk')
    .join('leads as l', 'l.id', 'bk.lead_id')
    .join('customers as cu', 'cu.id', 'bk.customer_id')
    .join('projects as p', 'p.id', 'bk.project_id')
    .join('builders as b', 'b.id', 'p.builder_id')
    .join('cities as c', 'c.id', 'p.city_id')
    .join('states as s', 's.id', 'c.state_id')
    .join('units as u', 'u.id', 'bk.unit_id')
    .leftJoin('partners as pt', 'pt.id', 'bk.partner_id')
    .leftJoin('users as se', 'se.id', 'bk.sales_exec_id')
    .leftJoin('users as cce', 'cce.id', 'bk.call_center_exec_id');

  if (cityId !== null) {
    bookingsQuery.where('p.city_id', cityId);
  }

  const unitsQuery = db('units').whereNull('deleted_at').orderBy('id', 'asc');
  if (cityId !== null) {
    unitsQuery.whereIn('project_id', db('projects').where('city_id', cityId).select('id'));
  }

  const [rows, docRows, historyRows, unitRows] = await Promise.all([
    bookingsQuery
      .select(
        'bk.*',
        'l.lead_code',
        'cu.customer_code',
        'cu.first_name as cust_first',
        'cu.last_name as cust_last',
        'cu.mobile as cust_mobile',
        'cu.email as cust_email',
        'p.project_code',
        'p.name as project_name',
        'c.id as city_id',
        'c.name as city_name',
        's.code as state_code',
        'b.id as builder_id',
        'b.builder_code',
        'b.name as builder_name',
        'u.unit_number',
        'u.floor as unit_floor',
        'u.unit_type',
        'u.area_sqft',
        'u.price as unit_price',
        'pt.partner_code',
        'pt.name as partner_name',
        'pt.referral_code as partner_ref',
        db.raw("NULLIF(TRIM(COALESCE(se.first_name, '') || ' ' || COALESCE(se.last_name, '')), '') AS sales_exec_name"),
        db.raw("NULLIF(TRIM(COALESCE(cce.first_name, '') || ' ' || COALESCE(cce.last_name, '')), '') AS cc_exec_name"),
      )
      .orderBy('bk.created_at', 'desc'),
    db('booking_documents').orderBy('uploaded_at', 'desc'),
    db('booking_status_history as h')
      .leftJoin('users as u', 'u.id', 'h.changed_by')
      .select(
        'h.*',
        db.raw("NULLIF(TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')), '') AS changed_by_name"),
      )
      .orderBy('h.created_at', 'desc'),
    unitsQuery,
  ]);

  const docsMap = new Map<number, Array<Record<string, unknown>>>();
  for (const d of docRows) {
    const bid = Number(d.booking_id);
    const list = docsMap.get(bid) ?? [];
    list.push({
      id: Number(d.id),
      doc_type: String(d.doc_type),
      file_name: String(d.file_name),
      file_url: String(d.file_url),
      uploaded_by: String(d.uploaded_by),
      uploaded_at: toIso(d.uploaded_at),
    });
    docsMap.set(bid, list);
  }

  const histMap = new Map<number, Array<Record<string, unknown>>>();
  for (const h of historyRows) {
    const bid = Number(h.booking_id);
    const list = histMap.get(bid) ?? [];
    list.push({
      id: String(h.id),
      from_status: h.from_status ? String(h.from_status) : null,
      to_status: String(h.to_status),
      actor_type: 'super_admin',
      changed_by: String(h.changed_by_name ?? 'Super Admin'),
      notes: h.notes ? String(h.notes) : null,
      created_at: toIso(h.created_at),
    });
    histMap.set(bid, list);
  }

  const bookings = rows.map((r) => {
    const id = Number(r.id);
    return {
      id,
      booking_code: String(r.booking_code),
      booking_sequence: Number(r.booking_sequence ?? id),
      status: String(r.status),
      booking_date: toDateStr(r.booking_date),
      booking_amount: Number(r.booking_amount ?? 0),
      total_value: Number(r.total_value ?? 0),
      agreement_value: Number(r.agreement_value ?? 0),
      notes: String(r.notes ?? ''),
      customer: {
        id: Number(r.customer_id),
        customer_code: String(r.customer_code),
        name: `${r.cust_first ?? ''} ${r.cust_last ?? ''}`.trim() || 'Customer',
        mobile: String(r.cust_mobile ?? ''),
        email: String(r.cust_email ?? ''),
      },
      project: {
        id: Number(r.project_id),
        project_code: String(r.project_code),
        name: String(r.project_name),
        city: {
          id: Number(r.city_id),
          name: String(r.city_name),
          state_code: String(r.state_code),
        },
      },
      builder: {
        id: Number(r.builder_id),
        builder_code: String(r.builder_code),
        name: String(r.builder_name),
      },
      unit: {
        id: Number(r.unit_id),
        unit_number: String(r.unit_number),
        floor: String(r.unit_floor ?? ''),
        unit_type: String(r.unit_type ?? ''),
        area_sqft: Number(r.area_sqft ?? 0),
        price: Number(r.unit_price ?? 0),
      },
      partner: r.partner_id
        ? {
            id: Number(r.partner_id),
            partner_code: String(r.partner_code ?? ''),
            name: String(r.partner_name ?? ''),
            referral_code: String(r.partner_ref ?? ''),
          }
        : null,
      lead: { id: Number(r.lead_id), lead_code: String(r.lead_code) },
      sales_exec: { id: Number(r.sales_exec_id ?? 0), name: String(r.sales_exec_name ?? 'Unassigned') },
      call_center_exec: r.call_center_exec_id
        ? { id: Number(r.call_center_exec_id), name: String(r.cc_exec_name ?? 'Exec') }
        : null,
      builder_action_deadline: r.builder_action_deadline ? toIso(r.builder_action_deadline) : toIso(r.created_at),
      builder_reminder_count: Number(r.builder_reminder_count ?? 0),
      builder_confirmed_at: r.builder_confirmed_at ? toIso(r.builder_confirmed_at) : null,
      builder_confirmed_by: r.builder_confirmed_by ? String(r.builder_confirmed_by) : null,
      builder_rejection_reason: r.builder_rejection_reason ? String(r.builder_rejection_reason) : null,
      crm_verified_at: r.crm_verified_at ? toIso(r.crm_verified_at) : null,
      crm_verified_by: r.crm_verified_by ? String(r.crm_verified_by) : null,
      crm_rejection_reason: r.crm_rejection_reason ? String(r.crm_rejection_reason) : null,
      confirmed_at: r.confirmed_at ? toIso(r.confirmed_at) : null,
      cancelled_at: r.cancelled_at ? toIso(r.cancelled_at) : null,
      cancelled_by: r.cancelled_by ? String(r.cancelled_by) : null,
      cancellation_category: r.cancellation_category ? String(r.cancellation_category) : null,
      cancellation_reason: r.cancellation_reason ? String(r.cancellation_reason) : null,
      clawback_status: String(r.clawback_status ?? 'none'),
      commission_status: String(r.commission_status ?? 'pending_booking_confirmation'),
      commission_amount: Number(r.commission_amount ?? 0),
      documents: docsMap.get(id) ?? [],
      status_history: histMap.get(id) ?? [],
      created_at: toIso(r.created_at),
      updated_at: toIso(r.updated_at),
    };
  });

  const units = unitRows.map((u) => ({
    id: Number(u.id),
    project_id: Number(u.project_id),
    unit_number: String(u.unit_number),
    floor: String(u.floor ?? ''),
    unit_type: String(u.unit_type ?? ''),
    area_sqft: Number(u.area_sqft ?? 0),
    price: Number(u.price ?? 0),
    status: String(u.status),
  }));

  return { bookings, units };
}

export async function bookingsRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];
  const sharedPreHandler = [authenticate, requireRoles('super_admin', 'city_admin')];

  app.get('/', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const cityId = await resolveCityScope(request);
    return sendSuccess(reply, await listBookingsPayload(cityId), 'Bookings retrieved');
  });

  app.get('/stats', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const cityId = await resolveCityScope(request);
    const payload = await listBookingsPayload(cityId);
    const todayStr = new Date().toISOString().slice(0, 10);
    const monthPrefix = todayStr.slice(0, 7);

    const byStatus: Record<string, number> = {
      pending: 0,
      builder_confirmed: 0,
      crm_verified: 0,
      confirmed: 0,
      cancelled: 0,
      rejected: 0,
      auto_cancelled: 0,
    };

    let todayCreated = 0;
    let todayConfirmed = 0;
    let todayCancelled = 0;
    let monthTotal = 0;
    let monthValue = 0;

    for (const b of payload.bookings) {
      const st = String(b.status ?? 'pending');
      byStatus[st] = (byStatus[st] ?? 0) + 1;
      const createdDate = String(b.created_at ?? '').slice(0, 10);
      const confirmedDate = String(b.confirmed_at ?? '').slice(0, 10);
      const cancelledDate = String(b.cancelled_at ?? '').slice(0, 10);

      if (createdDate === todayStr) todayCreated += 1;
      if (confirmedDate === todayStr) todayConfirmed += 1;
      if (cancelledDate === todayStr) todayCancelled += 1;

      if (createdDate.startsWith(monthPrefix)) {
        monthTotal += 1;
        monthValue += Number(b.total_value ?? 0);
      }
    }

    return sendSuccess(
      reply,
      {
        city_id: cityId,
        today: {
          bookings_created: todayCreated,
          bookings_confirmed: todayConfirmed,
          bookings_cancelled: todayCancelled,
        },
        this_month: {
          total_bookings: monthTotal,
          pending_builder_confirmation: byStatus.pending ?? 0,
          pending_crm_verification: byStatus.builder_confirmed ?? 0,
          confirmed: byStatus.confirmed ?? 0,
          cancelled: byStatus.cancelled ?? 0,
          rejected: byStatus.rejected ?? 0,
          total_value: monthValue,
          avg_booking_value: monthTotal > 0 ? Math.round(monthValue / monthTotal) : 0,
        },
        by_status: byStatus,
      },
      'Booking stats retrieved',
    );
  });

  app.get('/export', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const cityId = await resolveCityScope(request);
    const actorId = getActorId(request);
    const payload = await listBookingsPayload(cityId);
    const buffer = buildBookingsExcelXml(payload.bookings);
    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `Bookings_${dateStr}.xls`;

    if (actorId) {
      await logAudit({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'report_export',
        entity_id: cityId ?? 0,
        entity_label: 'Bookings',
        city_id: cityId,
        action: 'export',
        old_value: null,
        new_value: { exported_count: payload.bookings.length, summary: `Exported ${payload.bookings.length} bookings` },
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    }

    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
    return reply.send(buffer);
  });

  app.get('/:id', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);
    const payload = await listBookingsPayload(cityId);
    const booking = payload.bookings.find((b) => b.id === id);
    if (!booking) throw new NotFoundError('Booking not found');
    return sendSuccess(reply, booking, 'Booking retrieved');
  });

  app.get('/:id/timeline', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);
    const payload = await listBookingsPayload(cityId);
    const booking = payload.bookings.find((b) => b.id === id);
    if (!booking) throw new NotFoundError('Booking not found');
    return sendSuccess(
      reply,
      {
        booking_id: id,
        booking_code: booking.booking_code,
        timeline: booking.status_history,
      },
      'Booking timeline retrieved',
    );
  });

  app.post('/', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createBookingSchema, request.body);
    const actorId = getActorId(request);

    const createdId = await withTransaction(async (trx) => {
      const [lead, unit] = await Promise.all([
        trx('leads').where({ id: input.lead_id }).whereNull('deleted_at').first(),
        trx('units').where({ id: input.unit_id, project_id: input.project_id }).whereNull('deleted_at').first(),
      ]);
      if (!lead) throw new ValidationError('Lead not found');
      if (!unit) throw new ValidationError('Unit not found in selected project');
      if (unit.status !== 'available' && unit.status !== 'on_hold') {
        throw new ConflictError(`Unit ${unit.unit_number} is not available`);
      }

      const maxRow = await trx('bookings').max('id as max_id').first();
      const seq = Number(maxRow?.max_id ?? 0) + 1;
      const bookingCode = `BK${String(seq).padStart(5, '0')}`;
      const deadline = new Date(Date.now() + 72 * 3600 * 1000);

      const [inserted] = await trx('bookings')
        .insert({
          booking_code: bookingCode,
          booking_sequence: seq,
          lead_id: input.lead_id,
          customer_id: lead.customer_id,
          project_id: input.project_id,
          unit_id: input.unit_id,
          partner_id: input.partner_id,
          sales_exec_id: input.sales_exec_id,
          call_center_exec_id: input.call_center_exec_id,
          booking_date: input.booking_date,
          booking_amount: input.booking_amount,
          total_value: input.total_value,
          agreement_value: input.agreement_value,
          status: 'pending',
          notes: input.notes || null,
          builder_action_deadline: deadline,
          created_by: actorId,
        })
        .returning<{ id: number }[]>('id');

      const bid = Number(inserted?.id);
      await trx('units').where({ id: unit.id }).update({ status: 'on_hold', updated_at: trx.fn.now() });
      await trx('booking_status_history').insert({
        booking_id: bid,
        from_status: null,
        to_status: 'pending',
        changed_by: actorId,
        notes: input.notes || 'Booking created',
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'booking',
        entity_id: bid,
        action: 'create',
        old_value: null,
        new_value: JSON.stringify({ booking_code: bookingCode, summary: `Created booking ${bookingCode}` }),
      });

      return bid;
    });

    await invalidateDashboard();
    const payload = await listBookingsPayload();
    const createdBooking = payload.bookings.find((b) => b.id === createdId);
    if (createdBooking?.builder.id) {
      const b = await db('builders').where({ id: createdBooking.builder.id }).select('name', 'login_email', 'contact_email').first();
      const to = b?.login_email || b?.contact_email;
      if (to) {
        await emailService.queueEmailSafe({
          to: String(to),
          ...emailTemplates.bookingUpdate({
            recipientName: String(b?.name ?? createdBooking.builder.name),
            bookingCode: createdBooking.booking_code,
            projectName: createdBooking.project.name,
            event: 'created',
          }),
          metadata: { bookingId: createdId, event: 'created' },
        });
      }
    }
    return sendCreated(reply, createdBooking, 'Booking created');
  });

  app.patch('/:id', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(editBookingSchema, request.body);
    const actorId = getActorId(request);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);

    await withTransaction(async (trx) => {
      const bk = await trx('bookings').where({ id }).first();
      if (!bk) throw new NotFoundError('Booking not found');
      if (String(bk.status) !== 'pending') {
        throw new ConflictError(
          `Booking can only be edited while pending. Current status: ${String(bk.status)}`,
        );
      }
      await trx('bookings').where({ id }).update({
        booking_amount: input.booking_amount,
        agreement_value: input.agreement_value,
        notes: input.notes || null,
        call_center_exec_id: input.call_center_exec_id,
        updated_at: trx.fn.now(),
      });
      await trx('booking_status_history').insert({
        booking_id: id,
        from_status: 'pending',
        to_status: 'pending',
        changed_by: actorId,
        notes: `Booking edited (${input.notes || 'amounts updated'})`,
      });
      await logAudit(
        {
          user_type: 'user',
          user_id: actorId,
          entity_type: 'booking',
          entity_id: id,
          entity_label: String(bk.booking_code),
          city_id: cityId,
          action: 'update',
          old_value: { booking_amount: bk.booking_amount, agreement_value: bk.agreement_value },
          new_value: {
            booking_amount: input.booking_amount,
            agreement_value: input.agreement_value,
            summary: `Edited booking ${bk.booking_code}`,
          },
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        },
        trx,
      );
    });

    const payload = await listBookingsPayload(cityId);
    return sendSuccess(reply, payload.bookings.find((b) => b.id === id), 'Booking updated');
  });

  app.post('/:id/builder-confirm', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { notes } = parseOrThrow(notesOnlySchema, request.body ?? {});
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const bk = await trx('bookings').where({ id }).first();
      if (!bk) throw new NotFoundError('Booking not found');
      const nextStatus = bk.status === 'crm_verified' ? 'confirmed' : 'builder_confirmed';
      await trx('bookings').where({ id }).update({
        status: nextStatus,
        builder_confirmed_at: trx.fn.now(),
        builder_confirmed_by: actorId,
        confirmed_at: nextStatus === 'confirmed' ? trx.fn.now() : bk.confirmed_at,
        updated_at: trx.fn.now(),
      });
      if (nextStatus === 'confirmed') {
        await trx('units').where({ id: bk.unit_id }).update({ status: 'booked', updated_at: trx.fn.now() });
        if (bk.lead_id) {
          await trx('leads').where({ id: bk.lead_id }).update({ status: 'booking_verified', updated_at: trx.fn.now() });
        }
        await generateCommissionsForConfirmedBooking(trx, { bookingId: id, entryBy: actorId });
      }
      await trx('booking_status_history').insert({
        booking_id: id,
        from_status: String(bk.status),
        to_status: nextStatus,
        changed_by: actorId,
        notes: notes ?? 'Builder confirmed',
      });
    });

    await invalidateDashboard();
    const payload = await listBookingsPayload();
    const confirmedBooking = payload.bookings.find((b) => b.id === id);
    if (confirmedBooking?.status === 'confirmed') {
      const b = await db('builders').where({ id: confirmedBooking.builder.id }).select('name', 'login_email', 'contact_email').first();
      const builderTo = b?.login_email || b?.contact_email;
      if (builderTo) {
        await emailService.queueEmailSafe({
          to: String(builderTo),
          ...emailTemplates.bookingUpdate({
            recipientName: String(b?.name ?? confirmedBooking.builder.name),
            bookingCode: confirmedBooking.booking_code,
            projectName: confirmedBooking.project.name,
            event: 'confirmed',
          }),
          metadata: { bookingId: id, event: 'confirmed', recipient: 'builder' },
        });
      }
      if (confirmedBooking.partner?.id) {
        const pt = await db('partners').where({ id: confirmedBooking.partner.id }).select('name', 'email').first();
        if (pt?.email) {
          await emailService.queueEmailSafe({
            to: String(pt.email),
            ...emailTemplates.bookingUpdate({
              recipientName: String(pt.name),
              bookingCode: confirmedBooking.booking_code,
              projectName: confirmedBooking.project.name,
              event: 'confirmed',
            }),
            metadata: { bookingId: id, event: 'confirmed', recipient: 'partner' },
          });
        }
      }
    }
    return sendSuccess(reply, confirmedBooking, 'Builder confirmed');
  });

  const handleCrmVerify = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { notes } = parseOrThrow(notesOnlySchema, request.body ?? {});
    const actorId = getActorId(request);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);

    await withTransaction(async (trx) => {
      const bk = await trx('bookings').where({ id }).first();
      if (!bk) throw new NotFoundError('Booking not found');
      if (request.authUser?.role === 'city_admin' && String(bk.status) !== 'builder_confirmed') {
        throw new ValidationError('Booking must be builder_confirmed before CRM verification');
      }
      const nextStatus = bk.status === 'builder_confirmed' ? 'confirmed' : 'crm_verified';
      await trx('bookings').where({ id }).update({
        status: nextStatus,
        crm_verified_at: trx.fn.now(),
        crm_verified_by: actorId,
        confirmed_at: nextStatus === 'confirmed' ? trx.fn.now() : bk.confirmed_at,
        updated_at: trx.fn.now(),
      });
      if (nextStatus === 'confirmed') {
        await trx('units').where({ id: bk.unit_id }).update({ status: 'booked', updated_at: trx.fn.now() });
        if (bk.lead_id) {
          await trx('leads').where({ id: bk.lead_id }).update({ status: 'booking_verified', updated_at: trx.fn.now() });
        }
        await generateCommissionsForConfirmedBooking(trx, { bookingId: id, entryBy: actorId });
      }
      await trx('booking_status_history').insert({
        booking_id: id,
        from_status: String(bk.status),
        to_status: nextStatus,
        changed_by: actorId,
        notes: notes ?? 'CRM verified',
      });
      await logAudit(
        {
          user_type: 'user',
          user_id: actorId,
          entity_type: 'booking',
          entity_id: id,
          entity_label: String(bk.booking_code),
          city_id: cityId,
          action: 'crm_verify',
          old_value: { status: bk.status },
          new_value: { status: nextStatus, notes: notes ?? null, summary: `CRM verified ${bk.booking_code}` },
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        },
        trx,
      );
    });

    await invalidateDashboard();
    const payload = await listBookingsPayload(cityId);
    const verifiedBooking = payload.bookings.find((b) => b.id === id);
    if (verifiedBooking?.status === 'confirmed') {
      const b = await db('builders').where({ id: verifiedBooking.builder.id }).select('name', 'login_email', 'contact_email').first();
      const builderTo = b?.login_email || b?.contact_email;
      if (builderTo) {
        await emailService.queueEmailSafe({
          to: String(builderTo),
          ...emailTemplates.bookingUpdate({
            recipientName: String(b?.name ?? verifiedBooking.builder.name),
            bookingCode: verifiedBooking.booking_code,
            projectName: verifiedBooking.project.name,
            event: 'confirmed',
          }),
          metadata: { bookingId: id, event: 'confirmed', recipient: 'builder' },
        });
      }
      if (verifiedBooking.partner?.id) {
        const pt = await db('partners').where({ id: verifiedBooking.partner.id }).select('name', 'email').first();
        if (pt?.email) {
          await emailService.queueEmailSafe({
            to: String(pt.email),
            ...emailTemplates.bookingUpdate({
              recipientName: String(pt.name),
              bookingCode: verifiedBooking.booking_code,
              projectName: verifiedBooking.project.name,
              event: 'confirmed',
            }),
            metadata: { bookingId: id, event: 'confirmed', recipient: 'partner' },
          });
        }
      }
    }
    return sendSuccess(reply, verifiedBooking, 'CRM verified');
  };

  app.post('/:id/crm-verify', { preHandler: sharedPreHandler }, handleCrmVerify);
  app.post('/:id/verify', { preHandler: sharedPreHandler }, handleCrmVerify);

  app.post('/:id/reject', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(reasonSchema, request.body);
    const actorId = getActorId(request);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);

    await withTransaction(async (trx) => {
      const bk = await trx('bookings').where({ id }).first();
      if (!bk) throw new NotFoundError('Booking not found');
      if (request.authUser?.role === 'city_admin' && String(bk.status) !== 'builder_confirmed') {
        throw new ValidationError('Only builder_confirmed bookings can be CRM rejected');
      }
      await trx('bookings').where({ id }).update({
        status: 'rejected',
        crm_rejection_reason: reason,
        updated_at: trx.fn.now(),
      });
      await trx('units').where({ id: bk.unit_id }).update({ status: 'available', updated_at: trx.fn.now() });
      await trx('booking_status_history').insert({
        booking_id: id,
        from_status: String(bk.status),
        to_status: 'rejected',
        changed_by: actorId,
        notes: reason,
      });
      await logAudit(
        {
          user_type: 'user',
          user_id: actorId,
          entity_type: 'booking',
          entity_id: id,
          entity_label: String(bk.booking_code),
          city_id: cityId,
          action: 'crm_reject',
          old_value: { status: bk.status },
          new_value: { status: 'rejected', reason, summary: `CRM rejected ${bk.booking_code}` },
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        },
        trx,
      );
    });

    await invalidateDashboard();
    const payload = await listBookingsPayload(cityId);
    const rejectedBooking = payload.bookings.find((b) => b.id === id);
    if (rejectedBooking?.builder.id) {
      const b = await db('builders').where({ id: rejectedBooking.builder.id }).select('name', 'login_email', 'contact_email').first();
      const to = b?.login_email || b?.contact_email;
      if (to) {
        await emailService.queueEmailSafe({
          to: String(to),
          ...emailTemplates.bookingUpdate({
            recipientName: String(b?.name ?? rejectedBooking.builder.name),
            bookingCode: rejectedBooking.booking_code,
            projectName: rejectedBooking.project.name,
            event: 'rejected',
            reason,
          }),
          metadata: { bookingId: id, event: 'rejected' },
        });
      }
    }
    return sendSuccess(reply, rejectedBooking, 'Booking rejected');
  });

  app.post('/:id/cancel', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(cancelSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);

    await withTransaction(async (trx) => {
      const bk = await trx('bookings').where({ id }).first();
      if (!bk) throw new NotFoundError('Booking not found');
      if (!['pending', 'builder_confirmed', 'crm_verified', 'confirmed'].includes(String(bk.status))) {
        throw new ConflictError(`Cannot cancel booking in ${String(bk.status)} status`);
      }

      const wasConfirmed = String(bk.status) === 'confirmed';
      let clawbackStatus = String(bk.clawback_status ?? 'none');
      if (wasConfirmed && bk.confirmed_at) {
        const daysSince = Math.floor(
          (Date.now() - new Date(String(bk.confirmed_at)).getTime()) / (1000 * 60 * 60 * 24),
        );
        clawbackStatus = daysSince <= 30 ? 'triggered' : 'manual_review';
      }

      await trx('bookings').where({ id }).update({
        status: 'cancelled',
        cancellation_date: trx.fn.now(),
        cancellation_category: input.category,
        cancellation_reason: input.reason,
        cancelled_at: trx.fn.now(),
        cancelled_by: actorName,
        clawback_status: clawbackStatus,
        updated_at: trx.fn.now(),
      });
      await trx('units').where({ id: bk.unit_id }).update({ status: 'available', updated_at: trx.fn.now() });
      await trx('booking_status_history').insert({
        booking_id: id,
        from_status: String(bk.status),
        to_status: 'cancelled',
        changed_by: actorId,
        notes: `${input.category}: ${input.reason}`,
      });
      await logAudit(
        {
          user_type: 'user',
          user_id: actorId,
          entity_type: 'booking',
          entity_id: id,
          entity_label: String(bk.booking_code),
          city_id: cityId,
          action: 'cancel',
          old_value: { status: bk.status },
          new_value: {
            status: 'cancelled',
            category: input.category,
            reason: input.reason,
            clawback_status: clawbackStatus,
            summary: `Cancelled booking ${bk.booking_code}`,
          },
          ip_address: request.ip,
          user_agent: request.headers['user-agent'] ?? null,
        },
        trx,
      );
    });

    await invalidateDashboard();
    const payload = await listBookingsPayload(cityId);
    const cancelledBooking = payload.bookings.find((b) => b.id === id);
    if (cancelledBooking?.builder.id) {
      const b = await db('builders').where({ id: cancelledBooking.builder.id }).select('name', 'login_email', 'contact_email').first();
      const builderTo = b?.login_email || b?.contact_email;
      if (builderTo) {
        await emailService.queueEmailSafe({
          to: String(builderTo),
          ...emailTemplates.bookingUpdate({
            recipientName: String(b?.name ?? cancelledBooking.builder.name),
            bookingCode: cancelledBooking.booking_code,
            projectName: cancelledBooking.project.name,
            event: 'cancelled',
            reason: input.reason,
          }),
          metadata: { bookingId: id, event: 'cancelled', recipient: 'builder' },
        });
      }
      if (cancelledBooking.partner?.id) {
        const pt = await db('partners').where({ id: cancelledBooking.partner.id }).select('name', 'email').first();
        if (pt?.email) {
          await emailService.queueEmailSafe({
            to: String(pt.email),
            ...emailTemplates.bookingUpdate({
              recipientName: String(pt.name),
              bookingCode: cancelledBooking.booking_code,
              projectName: cancelledBooking.project.name,
              event: 'cancelled',
              reason: input.reason,
            }),
            metadata: { bookingId: id, event: 'cancelled', recipient: 'partner' },
          });
        }
      }
    }
    return sendSuccess(reply, cancelledBooking, 'Booking cancelled');
  });

  app.get('/:id/documents', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);
    const docs = await db('booking_documents').where({ booking_id: id }).orderBy('uploaded_at', 'desc');
    return sendSuccess(reply, docs, 'Documents retrieved');
  });

  app.post('/:id/documents', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(docSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);

    const [inserted] = await db('booking_documents')
      .insert({
        booking_id: id,
        doc_type: input.doc_type,
        file_name: input.file_name,
        file_url: `/uploads/bookings/${id}/${encodeURIComponent(input.file_name)}`,
        uploaded_by: actorName,
      })
      .returning('id');

    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'booking_document',
      entity_id: Number(inserted?.id ?? id),
      entity_label: input.file_name,
      city_id: cityId,
      action: 'create',
      old_value: null,
      new_value: { booking_id: id, doc_type: input.doc_type, file_name: input.file_name },
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });

    const payload = await listBookingsPayload(cityId);
    return sendCreated(reply, payload.bookings.find((b) => b.id === id), 'Document added');
  });

  app.delete('/:id/documents/:docId', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id, docId } = parseOrThrow(docParamSchema, request.params);
    const actorId = getActorId(request);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);

    await db('booking_documents').where({ id: docId, booking_id: id }).del();
    await logAudit({
      user_type: 'user',
      user_id: actorId,
      entity_type: 'booking_document',
      entity_id: docId,
      entity_label: `doc-${docId}`,
      city_id: cityId,
      action: 'delete',
      old_value: { booking_id: id, doc_id: docId },
      new_value: null,
      ip_address: request.ip,
      user_agent: request.headers['user-agent'] ?? null,
    });

    const payload = await listBookingsPayload(cityId);
    return sendSuccess(reply, payload.bookings.find((b) => b.id === id), 'Document removed');
  });

  app.get('/:id/documents/:docId/download', { preHandler: sharedPreHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id, docId } = parseOrThrow(docParamSchema, request.params);
    const cityId = await resolveCityScope(request);
    await assertBookingCityScope(id, cityId);
    const doc = await db('booking_documents').where({ id: docId, booking_id: id }).first();
    if (!doc) throw new NotFoundError('Document not found');
    return sendSuccess(
      reply,
      {
        id: Number(doc.id),
        file_name: String(doc.file_name),
        download_url: String(doc.file_url),
        expires_in_seconds: 300,
      },
      'Download URL generated',
    );
  });
}
