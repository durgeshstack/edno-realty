import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { emailService, emailTemplates } from '../../core/email/index.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { logger } from '../../core/logger/index.js';
import { cacheInvalidatePattern } from '../../core/redis/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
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

async function listBookingsPayload() {
  const [rows, docRows, historyRows, unitRows] = await Promise.all([
    db('bookings as bk')
      .join('leads as l', 'l.id', 'bk.lead_id')
      .join('customers as cu', 'cu.id', 'bk.customer_id')
      .join('projects as p', 'p.id', 'bk.project_id')
      .join('builders as b', 'b.id', 'p.builder_id')
      .join('cities as c', 'c.id', 'p.city_id')
      .join('states as s', 's.id', 'c.state_id')
      .join('units as u', 'u.id', 'bk.unit_id')
      .leftJoin('partners as pt', 'pt.id', 'bk.partner_id')
      .leftJoin('users as se', 'se.id', 'bk.sales_exec_id')
      .leftJoin('users as cce', 'cce.id', 'bk.call_center_exec_id')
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
    db('units').whereNull('deleted_at').orderBy('id', 'asc'),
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

  app.get('/', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await listBookingsPayload(), 'Bookings retrieved');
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

  app.patch('/:id', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(editBookingSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const bk = await trx('bookings').where({ id }).first();
      if (!bk) throw new NotFoundError('Booking not found');
      await trx('bookings').where({ id }).update({
        booking_amount: input.booking_amount,
        agreement_value: input.agreement_value,
        notes: input.notes || null,
        call_center_exec_id: input.call_center_exec_id,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'booking',
        entity_id: id,
        action: 'update',
        old_value: null,
        new_value: JSON.stringify({ summary: `Edited booking ${bk.booking_code}` }),
      });
    });

    const payload = await listBookingsPayload();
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

  app.post('/:id/crm-verify', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { notes } = parseOrThrow(notesOnlySchema, request.body ?? {});
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const bk = await trx('bookings').where({ id }).first();
      if (!bk) throw new NotFoundError('Booking not found');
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
      }
      await trx('booking_status_history').insert({
        booking_id: id,
        from_status: String(bk.status),
        to_status: nextStatus,
        changed_by: actorId,
        notes: notes ?? 'CRM verified',
      });
    });

    await invalidateDashboard();
    const payload = await listBookingsPayload();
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
  });

  app.post('/:id/reject', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(reasonSchema, request.body);
    const actorId = getActorId(request);

    await withTransaction(async (trx) => {
      const bk = await trx('bookings').where({ id }).first();
      if (!bk) throw new NotFoundError('Booking not found');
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
    });

    await invalidateDashboard();
    const payload = await listBookingsPayload();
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

  app.post('/:id/cancel', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(cancelSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    await withTransaction(async (trx) => {
      const bk = await trx('bookings').where({ id }).first();
      if (!bk) throw new NotFoundError('Booking not found');
      await trx('bookings').where({ id }).update({
        status: 'cancelled',
        cancellation_date: trx.fn.now(),
        cancellation_category: input.category,
        cancellation_reason: input.reason,
        cancelled_at: trx.fn.now(),
        cancelled_by: actorName,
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
    });

    await invalidateDashboard();
    const payload = await listBookingsPayload();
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

  app.post('/:id/documents', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(docSchema, request.body);
    const actorName = getActorName(request);
    await db('booking_documents').insert({
      booking_id: id,
      doc_type: input.doc_type,
      file_name: input.file_name,
      file_url: `/uploads/bookings/${id}/${encodeURIComponent(input.file_name)}`,
      uploaded_by: actorName,
    });
    const payload = await listBookingsPayload();
    return sendCreated(reply, payload.bookings.find((b) => b.id === id), 'Document added');
  });

  app.delete('/:id/documents/:docId', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id, docId } = parseOrThrow(docParamSchema, request.params);
    await db('booking_documents').where({ id: docId, booking_id: id }).del();
    const payload = await listBookingsPayload();
    return sendSuccess(reply, payload.bookings.find((b) => b.id === id), 'Document removed');
  });
}
