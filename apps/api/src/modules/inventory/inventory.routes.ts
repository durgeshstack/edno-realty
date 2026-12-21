import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const rejectSchema = z.object({
  reason: z.string().trim().min(3).max(1000),
});

const bulkVerifySchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(100),
});

const proposeSchema = z.object({
  unit_id: z.coerce.number().int().positive(),
  change_type: z.enum(['price', 'status']),
  new_price: z.coerce.number().positive().optional(),
  new_status: z.enum(['available', 'on_hold', 'blocked', 'booked', 'sold']).optional(),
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

async function listInventoryPayload() {
  const [unitRows, requestRows] = await Promise.all([
    db('units').orderBy('id', 'asc'),
    db('unit_change_requests as r')
      .join('projects as p', 'p.id', 'r.project_id')
      .join('builders as b', 'b.id', 'r.builder_id')
      .join('cities as c', 'c.id', 'r.city_id')
      .join('states as s', 's.id', 'c.state_id')
      .select(
        'r.*',
        'p.project_code',
        'p.name as project_name',
        'b.builder_code',
        'b.name as builder_name',
        'b.contact_email as builder_email',
        'c.name as city_name',
        's.code as state_code',
      )
      .orderBy('r.submitted_at', 'desc'),
  ]);

  const units = unitRows.map((u) => ({
    id: Number(u.id),
    project_id: Number(u.project_id),
    unit_number: String(u.unit_number),
    floor: String(u.floor ?? ''),
    unit_type: String(u.unit_type ?? ''),
    area_sqft: Number(u.area_sqft ?? 0),
    price: Number(u.price ?? 0),
    status: String(u.status),
    is_booked: u.status === 'booked' || u.status === 'sold',
    last_verified_at: toIso(u.last_verified_at ?? u.updated_at),
    deleted_at: u.deleted_at ? toIso(u.deleted_at) : null,
    deleted_by: u.deleted_by ? String(u.deleted_by) : null,
  }));

  const requests = requestRows.map((r) => ({
    id: Number(r.id),
    project: {
      id: Number(r.project_id),
      project_code: String(r.project_code),
      name: String(r.project_name),
    },
    builder: {
      id: Number(r.builder_id),
      builder_code: String(r.builder_code),
      name: String(r.builder_name),
      contact_email: String(r.builder_email ?? ''),
    },
    city: {
      id: Number(r.city_id),
      name: String(r.city_name),
      state_code: String(r.state_code),
    },
    unit_id: r.unit_id ? Number(r.unit_id) : null,
    unit_number: String(r.unit_number),
    change_type: String(r.change_type),
    old_value: r.old_value ?? null,
    new_value: r.new_value ?? null,
    submitted_at: toIso(r.submitted_at),
    status: String(r.status),
    superseded_at: r.superseded_at ? toIso(r.superseded_at) : null,
    bulk_id: r.bulk_id ? String(r.bulk_id) : null,
    reviewed_by: r.reviewed_by ? String(r.reviewed_by) : null,
    reviewed_at: r.reviewed_at ? toIso(r.reviewed_at) : null,
    rejection_reason: r.rejection_reason ? String(r.rejection_reason) : null,
  }));

  return { units, requests };
}

async function applyVerifyRequest(requestId: number, actorId: number | null, actorName: string, trx: typeof db) {
  const reqRow = await trx('unit_change_requests').where({ id: requestId }).first();
  if (!reqRow) throw new NotFoundError('Change request not found');
  if (reqRow.status !== 'pending') {
    throw new ConflictError('Only pending requests can be verified');
  }
  const nv = (reqRow.new_value ?? {}) as Record<string, unknown>;
  let resolvedUnitId = reqRow.unit_id ? Number(reqRow.unit_id) : null;

  if (reqRow.change_type === 'new_unit') {
    const [inserted] = await trx('units')
      .insert({
        unit_code: `UNIT-${reqRow.project_id}-${String(nv.unit_number ?? reqRow.unit_number)}`,
        project_id: reqRow.project_id,
        unit_number: String(nv.unit_number ?? reqRow.unit_number),
        floor: String(nv.floor ?? ''),
        unit_type: String(nv.unit_type ?? ''),
        area_sqft: Number(nv.area_sqft ?? 0),
        price: Number(nv.price ?? 0),
        status: String(nv.status ?? 'available'),
        last_verified_at: trx.fn.now(),
        verified_by: actorId,
        updated_by: actorId,
      })
      .returning<{ id: number }[]>('id');
    resolvedUnitId = Number(inserted?.id);
  } else {
    const unit = await trx('units').where({ id: reqRow.unit_id }).first();
    if (!unit) throw new NotFoundError('Target unit not found');
    if (unit.status === 'booked' || unit.status === 'sold') {
      throw new ConflictError(`Cannot verify: unit ${unit.unit_number} is booked/sold`);
    }
    if (reqRow.change_type === 'price' && nv.price !== undefined) {
      await trx('units').where({ id: unit.id }).update({
        price: Number(nv.price),
        last_verified_at: trx.fn.now(),
        verified_by: actorId,
        updated_by: actorId,
        updated_at: trx.fn.now(),
      });
    } else if (reqRow.change_type === 'status' && nv.status) {
      await trx('units').where({ id: unit.id }).update({
        status: String(nv.status),
        last_verified_at: trx.fn.now(),
        verified_by: actorId,
        updated_by: actorId,
        updated_at: trx.fn.now(),
      });
    } else if (reqRow.change_type === 'removal') {
      await trx('units').where({ id: unit.id }).update({
        deleted_at: trx.fn.now(),
        deleted_by: actorName,
        last_verified_at: trx.fn.now(),
        verified_by: actorId,
        updated_by: actorId,
        updated_at: trx.fn.now(),
      });
    }
  }

  await trx('unit_change_requests').where({ id: requestId }).update({
    unit_id: resolvedUnitId,
    status: 'verified',
    reviewed_by: actorName,
    reviewed_at: trx.fn.now(),
  });
  await trx('audit_logs').insert({
    user_type: 'user',
    user_id: actorId,
    entity_type: 'unit_change_request',
    entity_id: requestId,
    action: 'verify',
    old_value: JSON.stringify(reqRow.old_value ?? null),
    new_value: JSON.stringify({ unit_id: resolvedUnitId, change_type: reqRow.change_type, summary: `Verified ${reqRow.change_type} on ${reqRow.unit_number}` }),
  });
  return { id: requestId, change_type: String(reqRow.change_type), unit_number: String(reqRow.unit_number) };
}

export async function inventoryRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin')];

  app.get('/', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await listInventoryPayload(), 'Inventory retrieved');
  });

  app.post('/requests', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(proposeSchema, request.body);
    const actorId = getActorId(request);

    const createdId = await withTransaction(async (trx) => {
      const unit = await trx('units').where({ id: input.unit_id }).whereNull('deleted_at').first();
      if (!unit) throw new NotFoundError('Unit not found');
      const project = await trx('projects').where({ id: unit.project_id }).first();
      if (!project) throw new ValidationError('Project missing for unit');

      await trx('unit_change_requests')
        .where({ unit_id: unit.id, change_type: input.change_type, status: 'pending' })
        .update({ status: 'superseded', superseded_at: trx.fn.now() });

      const oldValue = input.change_type === 'price' ? { price: Number(unit.price ?? 0) } : { status: String(unit.status) };
      const newValue = input.change_type === 'price' ? { price: input.new_price } : { status: input.new_status };

      const [inserted] = await trx('unit_change_requests')
        .insert({
          project_id: project.id,
          builder_id: project.builder_id,
          city_id: project.city_id,
          unit_id: unit.id,
          unit_number: unit.unit_number,
          change_type: input.change_type,
          old_value: JSON.stringify(oldValue),
          new_value: JSON.stringify(newValue),
          status: 'pending',
        })
        .returning<{ id: number }[]>('id');

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'unit_change_request',
        entity_id: Number(inserted?.id),
        action: 'create',
        old_value: JSON.stringify(oldValue),
        new_value: JSON.stringify({ ...newValue, summary: `Proposed ${input.change_type} change on ${unit.unit_number}` }),
      });

      return Number(inserted?.id);
    });

    const payload = await listInventoryPayload();
    return sendCreated(reply, payload.requests.find((r) => r.id === createdId), 'Change request created');
  });

  app.post('/requests/:id/verify', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    await withTransaction((trx) => applyVerifyRequest(id, actorId, actorName, trx));
    return sendSuccess(reply, await listInventoryPayload(), 'Change verified');
  });

  app.post('/requests/:id/reject', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(rejectSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    await withTransaction(async (trx) => {
      const reqRow = await trx('unit_change_requests').where({ id }).first();
      if (!reqRow) throw new NotFoundError('Change request not found');
      if (reqRow.status !== 'pending') throw new ConflictError('Only pending requests can be rejected');
      await trx('unit_change_requests').where({ id }).update({
        status: 'rejected',
        rejection_reason: reason,
        reviewed_by: actorName,
        reviewed_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'unit_change_request',
        entity_id: id,
        action: 'reject',
        old_value: null,
        new_value: JSON.stringify({ reason, summary: `Rejected ${reqRow.change_type} on ${reqRow.unit_number}` }),
      });
    });

    return sendSuccess(reply, await listInventoryPayload(), 'Change rejected');
  });

  app.post('/requests/bulk-verify', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { ids } = parseOrThrow(bulkVerifySchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);

    const verified: Array<{ id: number; change_type: string; unit_number: string; status: 'verified' }> = [];
    const failed: Array<{ id: number; change_type: string; unit_number: string; error: string; message: string }> = [];

    for (const id of ids) {
      try {
        const res = await withTransaction((trx) => applyVerifyRequest(id, actorId, actorName, trx));
        verified.push({ ...res, status: 'verified' });
      } catch (err) {
        failed.push({
          id,
          change_type: 'unknown',
          unit_number: '',
          error: err instanceof Error ? err.name : 'ERROR',
          message: err instanceof Error ? err.message : 'Verification failed',
        });
      }
    }

    return sendSuccess(
      reply,
      {
        verified,
        failed,
        summary: { total: ids.length, verified: verified.length, failed: failed.length },
      },
      'Bulk verification finished',
    );
  });
}
