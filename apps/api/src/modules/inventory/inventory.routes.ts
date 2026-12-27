import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db, withTransaction } from '../../core/database/index.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { logAudit } from '../audit/audit.service.js';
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

async function assertRequestCityScope(
  requestId: number,
  cityId: number | null,
): Promise<void> {
  if (cityId === null) return;
  const row = await db('unit_change_requests as r')
    .join('projects as p', 'p.id', 'r.project_id')
    .where('r.id', requestId)
    .select('p.city_id')
    .first();
  if (!row) {
    throw new NotFoundError('Change request not found');
  }
  if (Number(row.city_id) !== cityId) {
    throw new ForbiddenError('Cannot access inventory change request outside your city');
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

function buildInventoryExcelXml(requests: Array<Record<string, unknown>>): Buffer {
  const headers = [
    'ID',
    'Project',
    'Builder',
    'City',
    'Unit Number',
    'Change Type',
    'Old Value',
    'New Value',
    'Submitted At',
    'Status',
    'Reviewed By',
    'Reviewed At',
    'Rejection Reason',
  ];
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');

  const dataXml = requests
    .map((r) => {
      const project = (r.project as Record<string, unknown>) ?? {};
      const builder = (r.builder as Record<string, unknown>) ?? {};
      const city = (r.city as Record<string, unknown>) ?? {};
      const cells = [
        r.id,
        project.name ?? '—',
        builder.name ?? '—',
        city.name ?? '—',
        r.unit_number ?? '—',
        r.change_type ?? '—',
        r.old_value ? JSON.stringify(r.old_value) : '—',
        r.new_value ? JSON.stringify(r.new_value) : '—',
        r.submitted_at ?? '—',
        r.status ?? '—',
        r.reviewed_by ?? '—',
        r.reviewed_at ?? '—',
        r.rejection_reason ?? '—',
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
<Worksheet ss:Name="Inventory Changes"><Table><Row>${headerXml}</Row>${dataXml}</Table></Worksheet>
</Workbook>`;

  return Buffer.from(xml, 'utf8');
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

async function listInventoryPayload(cityId: number | null = null) {
  const unitsQuery = db('units').orderBy('id', 'asc');
  if (cityId !== null) {
    unitsQuery.whereIn('project_id', db('projects').where('city_id', cityId).select('id'));
  }

  const reqQuery = db('unit_change_requests as r')
    .join('projects as p', 'p.id', 'r.project_id')
    .join('builders as b', 'b.id', 'r.builder_id')
    .join('cities as c', 'c.id', 'r.city_id')
    .join('states as s', 's.id', 'c.state_id');

  if (cityId !== null) {
    reqQuery.where('p.city_id', cityId);
  }

  const [unitRows, requestRows] = await Promise.all([
    unitsQuery,
    reqQuery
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
    builder_commission_percent:
      u.builder_commission_percent !== null && u.builder_commission_percent !== undefined
        ? Number(u.builder_commission_percent)
        : null,
    builder_commission_flat_amount:
      u.builder_commission_flat_amount !== null && u.builder_commission_flat_amount !== undefined
        ? Number(u.builder_commission_flat_amount)
        : null,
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
    const activeBooking = await trx('bookings')
      .where({ unit_id: unit.id })
      .whereIn('status', ['pending', 'builder_confirmed', 'crm_verified', 'confirmed'])
      .first();
    if (activeBooking) {
      throw new ConflictError(
        `Cannot verify: unit ${unit.unit_number} has an active booking (${String(activeBooking.booking_code)})`,
      );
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
  const sharedPreHandler = [authenticate, requireRoles('super_admin', 'city_admin')];

  const handleList = async (request: FastifyRequest, reply: FastifyReply) => {
    const cityId = await resolveCityScope(request);
    return sendSuccess(reply, await listInventoryPayload(cityId), 'Inventory retrieved');
  };

  app.get('/', { preHandler: sharedPreHandler }, handleList);
  app.get('/change-requests', { preHandler: sharedPreHandler }, handleList);

  const handleStats = async (request: FastifyRequest, reply: FastifyReply) => {
    const cityId = await resolveCityScope(request);
    const payload = await listInventoryPayload(cityId);
    const pending = payload.requests.filter((r) => r.status === 'pending');
    const by_change_type: Record<string, number> = {
      price: 0,
      status: 0,
      new_unit: 0,
      removal: 0,
    };
    const projectMap = new Map<number, { project_id: number; project_name: string; pending: number }>();

    for (const r of pending) {
      const ct = String(r.change_type);
      by_change_type[ct] = (by_change_type[ct] ?? 0) + 1;
      const pid = Number(r.project.id);
      const existing = projectMap.get(pid) ?? {
        project_id: pid,
        project_name: String(r.project.name),
        pending: 0,
      };
      existing.pending += 1;
      projectMap.set(pid, existing);
    }

    return sendSuccess(
      reply,
      {
        city_id: cityId,
        pending_count: pending.length,
        by_change_type,
        by_project: Array.from(projectMap.values()),
      },
      'Inventory stats retrieved',
    );
  };

  app.get('/requests/stats', { preHandler: sharedPreHandler }, handleStats);
  app.get('/change-requests/stats', { preHandler: sharedPreHandler }, handleStats);

  const handleExport = async (request: FastifyRequest, reply: FastifyReply) => {
    const cityId = await resolveCityScope(request);
    const actorId = getActorId(request);
    const payload = await listInventoryPayload(cityId);
    const buffer = buildInventoryExcelXml(payload.requests);
    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `InventoryChanges_${dateStr}.xls`;

    if (actorId) {
      await logAudit({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'report_export',
        entity_id: cityId ?? 0,
        entity_label: 'InventoryChanges',
        city_id: cityId,
        action: 'export',
        old_value: null,
        new_value: { exported_count: payload.requests.length },
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    }

    reply.header('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    reply.header('Content-Disposition', `attachment; filename="${fileName}"`);
    return reply.send(buffer);
  };

  app.get('/requests/export', { preHandler: sharedPreHandler }, handleExport);
  app.get('/change-requests/export', { preHandler: sharedPreHandler }, handleExport);

  const handleGetById = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const cityId = await resolveCityScope(request);
    await assertRequestCityScope(id, cityId);
    const payload = await listInventoryPayload(cityId);
    const item = payload.requests.find((r) => r.id === id);
    if (!item) throw new NotFoundError('Change request not found');
    return sendSuccess(reply, item, 'Change request retrieved');
  };

  app.get('/requests/:id', { preHandler: sharedPreHandler }, handleGetById);
  app.get('/change-requests/:id', { preHandler: sharedPreHandler }, handleGetById);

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

  const handleVerify = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    const cityId = await resolveCityScope(request);
    await assertRequestCityScope(id, cityId);
    await withTransaction((trx) => applyVerifyRequest(id, actorId, actorName, trx));
    return sendSuccess(reply, await listInventoryPayload(cityId), 'Change verified');
  };

  app.post('/requests/:id/verify', { preHandler: sharedPreHandler }, handleVerify);
  app.post('/change-requests/:id/verify', { preHandler: sharedPreHandler }, handleVerify);

  const handleReject = async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(rejectSchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    const cityId = await resolveCityScope(request);
    await assertRequestCityScope(id, cityId);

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
        city_id: cityId,
        action: 'reject',
        old_value: null,
        new_value: JSON.stringify({ reason, summary: `Rejected ${reqRow.change_type} on ${reqRow.unit_number}` }),
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
    });

    return sendSuccess(reply, await listInventoryPayload(cityId), 'Change rejected');
  };

  app.post('/requests/:id/reject', { preHandler: sharedPreHandler }, handleReject);
  app.post('/change-requests/:id/reject', { preHandler: sharedPreHandler }, handleReject);

  const handleBulkVerify = async (request: FastifyRequest, reply: FastifyReply) => {
    const { ids } = parseOrThrow(bulkVerifySchema, request.body);
    const actorId = getActorId(request);
    const actorName = getActorName(request);
    const cityId = await resolveCityScope(request);

    const verified: Array<{ id: number; change_type: string; unit_number: string; status: 'verified' }> = [];
    const failed: Array<{ id: number; change_type: string; unit_number: string; error: string; message: string }> = [];

    for (const id of ids) {
      try {
        await assertRequestCityScope(id, cityId);
        const res = await withTransaction((trx) => applyVerifyRequest(id, actorId, actorName, trx));
        verified.push({ ...res, status: 'verified' });
      } catch (err) {
        failed.push({
          id,
          change_type: 'unknown',
          unit_number: '',
          error: err instanceof ForbiddenError ? 'out_of_scope' : err instanceof Error ? err.name : 'ERROR',
          message: err instanceof Error ? err.message : 'Verification failed',
        });
      }
    }

    if (actorId) {
      await logAudit({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'unit_change_request',
        entity_id: cityId ?? 0,
        entity_label: 'bulk_verify',
        city_id: cityId,
        action: 'bulk_verify',
        old_value: null,
        new_value: { total: ids.length, verified: verified.length, failed: failed.length },
        ip_address: request.ip,
        user_agent: request.headers['user-agent'] ?? null,
      });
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
  };

  app.post('/requests/bulk-verify', { preHandler: sharedPreHandler }, handleBulkVerify);
  app.post('/change-requests/bulk-verify', { preHandler: sharedPreHandler }, handleBulkVerify);

  const unitCommissionSchema = z.object({
    builder_commission_percent: z.coerce.number().min(0).max(100).nullable().optional(),
    builder_commission_flat_amount: z.coerce.number().min(0).nullable().optional(),
  });

  const bulkUnitCommissionSchema = z.object({
    unit_ids: z.array(z.coerce.number().int().positive()).min(1).max(200),
    builder_commission_percent: z.coerce.number().min(0).max(100).nullable().optional(),
    builder_commission_flat_amount: z.coerce.number().min(0).nullable().optional(),
  });

  const projectIdParamSchema = z.object({ projectId: z.coerce.number().int().positive() });

  app.patch(
    '/units/:id/commission',
    { preHandler: sharedPreHandler },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { id } = parseOrThrow(idParamSchema, request.params);
      const input = parseOrThrow(unitCommissionSchema, request.body ?? {});
      const cityId = await resolveCityScope(request);
      const actorId = getActorId(request);

      const result = await withTransaction(async (trx) => {
        const unit = await trx('units as u')
          .join('projects as p', 'p.id', 'u.project_id')
          .where('u.id', id)
          .whereNull('u.deleted_at')
          .select(
            'u.id',
            'u.unit_number',
            'u.project_id',
            'u.builder_commission_percent',
            'u.builder_commission_flat_amount',
            'p.city_id',
          )
          .first();

        if (!unit) throw new NotFoundError('Unit not found');
        if (cityId !== null && Number(unit.city_id) !== cityId) {
          throw new ForbiddenError('Cannot update unit outside your city');
        }

        const nextPct =
          input.builder_commission_percent !== undefined
            ? input.builder_commission_percent
            : unit.builder_commission_percent !== null
              ? Number(unit.builder_commission_percent)
              : null;
        const nextFlat =
          input.builder_commission_flat_amount !== undefined
            ? input.builder_commission_flat_amount
            : unit.builder_commission_flat_amount !== null
              ? Number(unit.builder_commission_flat_amount)
              : null;

        await trx('units').where({ id }).update({
          builder_commission_percent: nextPct,
          builder_commission_flat_amount: nextFlat,
          updated_by: actorId,
          updated_at: trx.fn.now(),
        });

        await logAudit(
          {
            user_type: 'user',
            user_id: actorId,
            entity_type: 'unit',
            entity_id: id,
            entity_label: String(unit.unit_number),
            city_id: Number(unit.city_id),
            action: 'update_commission',
            old_value: {
              builder_commission_percent: unit.builder_commission_percent,
              builder_commission_flat_amount: unit.builder_commission_flat_amount,
            },
            new_value: {
              builder_commission_percent: nextPct,
              builder_commission_flat_amount: nextFlat,
            },
            ip_address: request.ip,
            user_agent: request.headers['user-agent'] ?? null,
          },
          trx,
        );

        return {
          id,
          project_id: Number(unit.project_id),
          unit_number: String(unit.unit_number),
          builder_commission_percent: nextPct,
          builder_commission_flat_amount: nextFlat,
        };
      });

      return sendSuccess(reply, result, 'Unit builder commission updated');
    },
  );

  app.patch(
    '/projects/:projectId/units/bulk-commission',
    { preHandler: sharedPreHandler },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { projectId } = parseOrThrow(projectIdParamSchema, request.params);
      const input = parseOrThrow(bulkUnitCommissionSchema, request.body ?? {});
      const cityId = await resolveCityScope(request);
      const actorId = getActorId(request);

      const updatedCount = await withTransaction(async (trx) => {
        const project = await trx('projects')
          .where({ id: projectId })
          .whereNull('deleted_at')
          .select('id', 'name', 'city_id')
          .first();

        if (!project) throw new NotFoundError('Project not found');
        if (cityId !== null && Number(project.city_id) !== cityId) {
          throw new ForbiddenError('Cannot update units outside your city');
        }

        const patch: Record<string, unknown> = {
          updated_by: actorId,
          updated_at: trx.fn.now(),
        };
        if (input.builder_commission_percent !== undefined) {
          patch.builder_commission_percent = input.builder_commission_percent;
        }
        if (input.builder_commission_flat_amount !== undefined) {
          patch.builder_commission_flat_amount = input.builder_commission_flat_amount;
        }

        const count = await trx('units')
          .where({ project_id: projectId })
          .whereIn('id', input.unit_ids)
          .whereNull('deleted_at')
          .update(patch);

        await logAudit(
          {
            user_type: 'user',
            user_id: actorId,
            entity_type: 'project',
            entity_id: projectId,
            entity_label: String(project.name),
            city_id: Number(project.city_id),
            action: 'bulk_update_unit_commission',
            old_value: null,
            new_value: {
              unit_ids: input.unit_ids,
              updated_count: count,
              builder_commission_percent: input.builder_commission_percent ?? null,
              builder_commission_flat_amount: input.builder_commission_flat_amount ?? null,
            },
            ip_address: request.ip,
            user_agent: request.headers['user-agent'] ?? null,
          },
          trx,
        );

        return count;
      });

      return sendSuccess(
        reply,
        { project_id: projectId, updated_count: updatedCount },
        `Updated commission for ${updatedCount} unit(s)`,
      );
    },
  );
}
