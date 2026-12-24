import crypto from 'node:crypto';
import { db, withTransaction } from '../../core/database/index.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../core/errors/index.js';
import { notificationService } from '../../core/notifications/index.js';
import {
  resolveBuilderScope,
  type BuilderScope,
} from '../builder-dashboard/builder-dashboard.service.js';
import type {
  BulkPriceChangeInput,
  ListBuilderInventoryQuery,
  ListChangeRequestsQuery,
  NewUnitProposalInput,
  PriceChangeInput,
  RemovalRequestInput,
  StatusChangeInput,
} from './builder-inventory.schema.js';

export { resolveBuilderScope };
export type { BuilderScope };

export interface RequestAuditMeta {
  ipAddress?: string;
  userAgent?: string;
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string' && v) return v;
  return new Date().toISOString();
}

async function getOwnedPublishedUnit(builderId: number, unitId: number) {
  const row = await db('units as u')
    .join('projects as p', 'p.id', 'u.project_id')
    .where('u.id', unitId)
    .whereNull('u.deleted_at')
    .whereNull('p.deleted_at')
    .select(
      'u.*',
      'p.builder_id',
      'p.city_id',
      'p.name as project_name',
      'p.project_code',
      'p.status as project_status',
    )
    .first();

  if (!row) {
    throw new NotFoundError('Unit not found.');
  }
  if (Number(row.builder_id) !== builderId) {
    throw new ForbiddenError('You do not have access to this unit.');
  }
  if (String(row.project_status) !== 'published') {
    throw new ForbiddenError(
      'Inventory proposals are only available for published projects. Edit draft/rejected units directly under Projects.',
    );
  }
  return row as Record<string, unknown>;
}

async function getUnitBookingInfo(unitId: number) {
  const booking = await db('bookings')
    .where({ unit_id: unitId })
    .orderBy('created_at', 'desc')
    .select('id', 'booking_code', 'status')
    .first();
  return booking
    ? {
        booking_id: Number(booking.id),
        booking_code: String(booking.booking_code),
        booking_status: String(booking.status),
      }
    : null;
}

function notifyCityAdminsInventoryQueuedAsync(input: {
  cityId: number;
  builderName: string;
  projectName: string;
  summary: string;
  requestId: number;
}) {
  setImmediate(() => {
    void (async () => {
      const admins = await db('users as u')
        .join('roles as r', 'r.id', 'u.role_id')
        .whereIn('r.slug', ['city_admin', 'super_admin'])
        .where('u.status', 'active')
        .whereNull('u.deleted_at')
        .where((qb) => {
          qb.where('r.slug', 'super_admin').orWhere('u.city_id', input.cityId);
        })
        .select('u.id');

      for (const a of admins as Array<{ id: number | string }>) {
        await notificationService.sendNow({
          recipientType: 'user',
          recipientId: Number(a.id),
          type: 'inventory_change_proposed',
          title: `Inventory Change Proposed: ${input.projectName}`,
          message: `${input.builderName}: ${input.summary}`,
          referenceType: 'unit_change_request',
          referenceId: input.requestId,
          link: '/super-admin/inventory',
          channels: ['in_app'],
        });
      }
    })().catch(() => {
      // Non-blocking
    });
  });
}

function formatChangeRequest(r: Record<string, unknown>) {
  return {
    id: Number(r.id),
    project_id: Number(r.project_id),
    project_name: r.project_name ? String(r.project_name) : undefined,
    project_code: r.project_code ? String(r.project_code) : undefined,
    unit_id: r.unit_id !== null && r.unit_id !== undefined ? Number(r.unit_id) : null,
    unit_number: String(r.unit_number),
    change_type: String(r.change_type),
    old_value: r.old_value ?? null,
    new_value: r.new_value ?? null,
    status: String(r.status),
    bulk_id: r.bulk_id ? String(r.bulk_id) : null,
    notes: r.notes ? String(r.notes) : null,
    rejection_reason: r.rejection_reason ? String(r.rejection_reason) : null,
    submitted_at: toIso(r.submitted_at),
    reviewed_at: r.reviewed_at ? toIso(r.reviewed_at) : null,
    superseded_at: r.superseded_at ? toIso(r.superseded_at) : null,
    cancelled_at: r.cancelled_at ? toIso(r.cancelled_at) : null,
  };
}

export async function listBuilderInventory(
  scope: BuilderScope,
  query: ListBuilderInventoryQuery,
) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const offset = (page - 1) * limit;

  const base = db('units as u')
    .join('projects as p', 'p.id', 'u.project_id')
    .where('p.builder_id', scope.id)
    .where('p.status', 'published')
    .whereNull('u.deleted_at')
    .whereNull('p.deleted_at');

  if (query.project_id && query.project_id !== 'all') {
    const pid = Number(query.project_id);
    if (Number.isInteger(pid) && pid > 0) {
      base.where('u.project_id', pid);
    }
  }
  if (query.status && query.status !== 'all') {
    base.where('u.status', query.status);
  }
  if (query.search) {
    const pat = `%${query.search}%`;
    base.where((qb) => {
      qb.whereILike('u.unit_number', pat)
        .orWhereILike('u.unit_code', pat)
        .orWhereILike('p.name', pat);
    });
  }
  if (query.from) {
    base.where('u.updated_at', '>=', `${query.from}T00:00:00Z`);
  }
  if (query.to) {
    base.where('u.updated_at', '<=', `${query.to}T23:59:59Z`);
  }
  if (query.pending_only) {
    base.whereExists(function () {
      this.select(db.raw('1'))
        .from('unit_change_requests as ucr')
        .whereRaw('ucr.unit_id = u.id')
        .where('ucr.status', 'pending');
    });
  }

  const [countRow, rows] = (await Promise.all([
    base.clone().count('* as cnt').first(),
    base
      .clone()
      .select(
        'u.id',
        'u.unit_code',
        'u.unit_number',
        'u.floor',
        'u.unit_type',
        'u.area_sqft',
        'u.price',
        'u.status',
        'u.last_verified_at',
        'u.updated_at',
        'p.id as project_id',
        'p.name as project_name',
        'p.project_code',
      )
      .orderBy('u.created_at', 'desc')
      .limit(limit)
      .offset(offset),
  ])) as [{ cnt?: unknown } | undefined, Array<Record<string, unknown>>];

  const unitIds = rows.map((r) => Number(r.id));
  const pendingRows =
    unitIds.length > 0
      ? ((await db('unit_change_requests')
          .whereIn('unit_id', unitIds)
          .where({ status: 'pending' })
          .orderBy('submitted_at', 'desc')) as Array<Record<string, unknown>>)
      : [];

  const pendingMap = new Map<number, Array<Record<string, unknown>>>();
  for (const pr of pendingRows) {
    const uid = Number(pr.unit_id);
    const list = pendingMap.get(uid) ?? [];
    list.push(formatChangeRequest(pr));
    pendingMap.set(uid, list);
  }

  const total = num(countRow?.cnt);
  return {
    units: rows.map((r) => {
      const uid = Number(r.id);
      return {
        id: uid,
        unit_code: String(r.unit_code),
        unit_number: String(r.unit_number),
        floor: r.floor ? String(r.floor) : null,
        unit_type: r.unit_type ? String(r.unit_type) : '',
        area_sqft: num(r.area_sqft),
        price: num(r.price),
        status: String(r.status),
        project: {
          id: Number(r.project_id),
          name: String(r.project_name),
          project_code: String(r.project_code),
        },
        last_verified_at: r.last_verified_at ? toIso(r.last_verified_at) : null,
        updated_at: toIso(r.updated_at),
        pending_changes: pendingMap.get(uid) ?? [],
      };
    }),
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getBuilderInventoryFilters(scope: BuilderScope) {
  const projects = await db('projects')
    .where({ builder_id: scope.id, status: 'published' })
    .whereNull('deleted_at')
    .select('id', 'name', 'project_code')
    .orderBy('name', 'asc');

  return {
    projects: (projects as Array<Record<string, unknown>>).map((p) => ({
      id: Number(p.id),
      name: String(p.name),
      project_code: String(p.project_code),
    })),
    unit_statuses: [
      { value: 'available', label: 'Available' },
      { value: 'on_hold', label: 'On Hold' },
      { value: 'booked', label: 'Booked' },
      { value: 'sold', label: 'Sold' },
      { value: 'blocked', label: 'Blocked' },
    ],
    change_types: [
      { value: 'price', label: 'Price Change' },
      { value: 'status', label: 'Status Change' },
      { value: 'new_unit', label: 'New Unit' },
      { value: 'removal', label: 'Removal' },
    ],
    change_statuses: [
      { value: 'pending', label: 'Pending Admin Verification' },
      { value: 'verified', label: 'Verified' },
      { value: 'rejected', label: 'Rejected' },
      { value: 'superseded', label: 'Superseded' },
      { value: 'cancelled', label: 'Cancelled' },
    ],
  };
}

export async function getBuilderInventoryStats(scope: BuilderScope) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400_000);

  const [unitRows, pendingRows, recentRows] = await Promise.all([
    db('units as u')
      .join('projects as p', 'p.id', 'u.project_id')
      .where('p.builder_id', scope.id)
      .where('p.status', 'published')
      .whereNull('u.deleted_at')
      .whereNull('p.deleted_at')
      .groupBy('u.status')
      .select('u.status', db.raw('COUNT(*) as cnt')),
    db('unit_change_requests')
      .where({ builder_id: scope.id, status: 'pending' })
      .groupBy('change_type')
      .select('change_type', db.raw('COUNT(*) as cnt')),
    db('unit_change_requests')
      .where({ builder_id: scope.id })
      .whereIn('status', ['verified', 'rejected'])
      .where('reviewed_at', '>=', sevenDaysAgo)
      .groupBy('status')
      .select('status', db.raw('COUNT(*) as cnt')),
  ]);

  const byStatus = { available: 0, on_hold: 0, booked: 0, sold: 0, blocked: 0 };
  let totalUnits = 0;
  for (const r of unitRows as Array<{ status: string; cnt: unknown }>) {
    const c = num(r.cnt);
    totalUnits += c;
    if (r.status in byStatus) {
      byStatus[r.status as keyof typeof byStatus] = c;
    }
  }

  const byType = { price: 0, status: 0, new_unit: 0, removal: 0 };
  let pendingTotal = 0;
  for (const r of pendingRows as Array<{ change_type: string; cnt: unknown }>) {
    const c = num(r.cnt);
    pendingTotal += c;
    if (r.change_type in byType) {
      byType[r.change_type as keyof typeof byType] = c;
    }
  }

  let verified7 = 0;
  let rejected7 = 0;
  for (const r of recentRows as Array<{ status: string; cnt: unknown }>) {
    if (r.status === 'verified') verified7 = num(r.cnt);
    if (r.status === 'rejected') rejected7 = num(r.cnt);
  }

  return {
    builder_id: scope.id,
    total_units: totalUnits,
    by_status: byStatus,
    pending_changes: {
      total: pendingTotal,
      by_type: byType,
    },
    recent_changes: {
      verified_last_7_days: verified7,
      rejected_last_7_days: rejected7,
    },
  };
}

export async function getBuilderUnitDetail(scope: BuilderScope, unitId: number) {
  const unit = await getOwnedPublishedUnit(scope.id, unitId);

  const [pendingRows, historyRows, bookingInfo] = await Promise.all([
    db('unit_change_requests')
      .where({ unit_id: unitId, status: 'pending' })
      .orderBy('submitted_at', 'desc'),
    db('unit_change_requests')
      .where({ unit_id: unitId })
      .orderBy('submitted_at', 'desc')
      .limit(10),
    getUnitBookingInfo(unitId),
  ]);

  return {
    id: Number(unit.id),
    unit_code: String(unit.unit_code),
    unit_number: String(unit.unit_number),
    floor: unit.floor ? String(unit.floor) : null,
    unit_type: unit.unit_type ? String(unit.unit_type) : '',
    area_sqft: num(unit.area_sqft),
    price: num(unit.price),
    status: String(unit.status),
    project: {
      id: Number(unit.project_id),
      name: String(unit.project_name),
      project_code: String(unit.project_code),
    },
    last_verified_at: unit.last_verified_at ? toIso(unit.last_verified_at) : null,
    booking_info: bookingInfo,
    pending_changes: (pendingRows as Array<Record<string, unknown>>).map(formatChangeRequest),
    change_history: (historyRows as Array<Record<string, unknown>>).map(formatChangeRequest),
  };
}

export async function proposeUnitPriceChange(
  scope: BuilderScope,
  unitId: number,
  input: PriceChangeInput,
  meta: RequestAuditMeta,
) {
  const unit = await getOwnedPublishedUnit(scope.id, unitId);
  const unitStatus = String(unit.status);

  if (unitStatus === 'booked' || unitStatus === 'sold') {
    const bookingInfo = await getUnitBookingInfo(unitId);
    const suffix = bookingInfo ? ` (${bookingInfo.booking_code} · ${bookingInfo.booking_status})` : '';
    throw new ConflictError(
      `This unit has an active booking${suffix}. Price/status changes are blocked.`,
      'unit_booked',
    );
  }

  const currentPrice = num(unit.price);
  if (input.new_price === currentPrice) {
    throw new BadRequestError('New price must be different from the current price.');
  }

  const result = await withTransaction(async (trx) => {
    const superseded = await trx('unit_change_requests')
      .where({ unit_id: unitId, change_type: 'price', status: 'pending' })
      .update({ status: 'superseded', superseded_at: new Date() });

    const [created] = await trx('unit_change_requests')
      .insert({
        project_id: Number(unit.project_id),
        builder_id: scope.id,
        city_id: Number(unit.city_id),
        unit_id: unitId,
        unit_number: String(unit.unit_number),
        change_type: 'price',
        old_value: JSON.stringify({ price: currentPrice }),
        new_value: JSON.stringify({ price: input.new_price }),
        notes: input.notes ?? null,
        status: 'pending',
      })
      .returning('*');

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'unit_change_request',
      entity_id: created.id,
      action: 'create',
      new_value: JSON.stringify({
        change_type: 'price',
        unit_id: unitId,
        old_price: currentPrice,
        new_price: input.new_price,
      }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });

    return { created: created as Record<string, unknown>, supersededCount: Number(superseded) };
  });

  notifyCityAdminsInventoryQueuedAsync({
    cityId: Number(unit.city_id),
    builderName: scope.name,
    projectName: String(unit.project_name),
    summary: `Price change proposed for ${String(unit.unit_number)} (${currentPrice} -> ${input.new_price})`,
    requestId: Number(result.created.id),
  });

  return {
    change_request: formatChangeRequest(result.created),
    superseded_previous: result.supersededCount > 0,
    message:
      result.supersededCount > 0
        ? 'Previous pending price change superseded. New change pending admin verification.'
        : 'Price change proposed. Pending admin verification.',
  };
}

export async function proposeUnitStatusChange(
  scope: BuilderScope,
  unitId: number,
  input: StatusChangeInput,
  meta: RequestAuditMeta,
) {
  const unit = await getOwnedPublishedUnit(scope.id, unitId);
  const currentStatus = String(unit.status);

  if (currentStatus === 'booked' || currentStatus === 'sold') {
    const bookingInfo = await getUnitBookingInfo(unitId);
    const suffix = bookingInfo ? ` (${bookingInfo.booking_code} · ${bookingInfo.booking_status})` : '';
    throw new ConflictError(
      `This unit has an active booking${suffix}. Price/status changes are blocked.`,
      'unit_booked',
    );
  }

  if (input.new_status === currentStatus) {
    throw new BadRequestError('New status must be different from the current status.');
  }

  const result = await withTransaction(async (trx) => {
    const superseded = await trx('unit_change_requests')
      .where({ unit_id: unitId, change_type: 'status', status: 'pending' })
      .update({ status: 'superseded', superseded_at: new Date() });

    const [created] = await trx('unit_change_requests')
      .insert({
        project_id: Number(unit.project_id),
        builder_id: scope.id,
        city_id: Number(unit.city_id),
        unit_id: unitId,
        unit_number: String(unit.unit_number),
        change_type: 'status',
        old_value: JSON.stringify({ status: currentStatus }),
        new_value: JSON.stringify({ status: input.new_status }),
        notes: input.notes ?? null,
        status: 'pending',
      })
      .returning('*');

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'unit_change_request',
      entity_id: created.id,
      action: 'create',
      new_value: JSON.stringify({
        change_type: 'status',
        unit_id: unitId,
        old_status: currentStatus,
        new_status: input.new_status,
      }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });

    return { created: created as Record<string, unknown>, supersededCount: Number(superseded) };
  });

  notifyCityAdminsInventoryQueuedAsync({
    cityId: Number(unit.city_id),
    builderName: scope.name,
    projectName: String(unit.project_name),
    summary: `Status change proposed for ${String(unit.unit_number)} (${currentStatus} -> ${input.new_status})`,
    requestId: Number(result.created.id),
  });

  return {
    change_request: formatChangeRequest(result.created),
    superseded_previous: result.supersededCount > 0,
    message:
      result.supersededCount > 0
        ? 'Previous pending status change superseded. New change pending admin verification.'
        : 'Status change proposed. Pending admin verification.',
  };
}

export async function proposeUnitRemoval(
  scope: BuilderScope,
  unitId: number,
  input: RemovalRequestInput,
  meta: RequestAuditMeta,
) {
  const unit = await getOwnedPublishedUnit(scope.id, unitId);
  const unitStatus = String(unit.status);

  const bookingInfo = await getUnitBookingInfo(unitId);
  if (bookingInfo || unitStatus === 'booked' || unitStatus === 'sold') {
    const suffix = bookingInfo ? ` (${bookingInfo.booking_code} · ${bookingInfo.booking_status})` : '';
    throw new ConflictError(
      `Units with any booking${suffix} cannot be removed.`,
      'unit_has_booking',
    );
  }

  const result = await withTransaction(async (trx) => {
    const superseded = await trx('unit_change_requests')
      .where({ unit_id: unitId, change_type: 'removal', status: 'pending' })
      .update({ status: 'superseded', superseded_at: new Date() });

    const [created] = await trx('unit_change_requests')
      .insert({
        project_id: Number(unit.project_id),
        builder_id: scope.id,
        city_id: Number(unit.city_id),
        unit_id: unitId,
        unit_number: String(unit.unit_number),
        change_type: 'removal',
        old_value: JSON.stringify({
          unit_number: unit.unit_number,
          status: unitStatus,
          price: num(unit.price),
        }),
        new_value: JSON.stringify({ deleted: true }),
        notes: input.notes ?? null,
        status: 'pending',
      })
      .returning('*');

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'unit_change_request',
      entity_id: created.id,
      action: 'create',
      new_value: JSON.stringify({ change_type: 'removal', unit_id: unitId }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });

    return { created: created as Record<string, unknown>, supersededCount: Number(superseded) };
  });

  notifyCityAdminsInventoryQueuedAsync({
    cityId: Number(unit.city_id),
    builderName: scope.name,
    projectName: String(unit.project_name),
    summary: `Removal requested for unit ${String(unit.unit_number)}`,
    requestId: Number(result.created.id),
  });

  return {
    change_request: formatChangeRequest(result.created),
    superseded_previous: result.supersededCount > 0,
    message: 'Removal requested. Pending admin verification.',
  };
}

export async function proposeNewUnit(
  scope: BuilderScope,
  input: NewUnitProposalInput,
  meta: RequestAuditMeta,
) {
  const project = await db('projects')
    .where({ id: input.project_id })
    .whereNull('deleted_at')
    .first();

  if (!project) {
    throw new NotFoundError('Project not found.');
  }
  if (Number(project.builder_id) !== scope.id) {
    throw new ForbiddenError('You do not have access to this project.');
  }
  if (String(project.status) !== 'published') {
    throw new ForbiddenError('New unit proposals via Inventory are only for published projects.');
  }

  const [existingUnit, pendingNewUnit] = await Promise.all([
    db('units')
      .where({ project_id: input.project_id })
      .whereRaw('LOWER(unit_number) = ?', [input.unit_number.trim().toLowerCase()])
      .whereNull('deleted_at')
      .first(),
    db('unit_change_requests')
      .where({ project_id: input.project_id, change_type: 'new_unit', status: 'pending' })
      .whereRaw('LOWER(unit_number) = ?', [input.unit_number.trim().toLowerCase()])
      .first(),
  ]);

  if (existingUnit || pendingNewUnit) {
    throw new ConflictError(
      `Unit number "${input.unit_number}" already exists or has a pending new unit request.`,
    );
  }

  const created = await withTransaction(async (trx) => {
    const [row] = await trx('unit_change_requests')
      .insert({
        project_id: input.project_id,
        builder_id: scope.id,
        city_id: Number(project.city_id),
        unit_id: null,
        unit_number: input.unit_number.trim(),
        change_type: 'new_unit',
        old_value: null,
        new_value: JSON.stringify({
          unit_number: input.unit_number.trim(),
          floor: input.floor.trim(),
          unit_type: input.unit_type.trim(),
          area_sqft: input.area_sqft,
          price: input.price,
          status: input.status,
        }),
        notes: input.notes ?? null,
        status: 'pending',
      })
      .returning('*');

    await trx('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'unit_change_request',
      entity_id: row.id,
      action: 'create',
      new_value: JSON.stringify({
        change_type: 'new_unit',
        project_id: input.project_id,
        unit_number: input.unit_number,
      }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });

    return row as Record<string, unknown>;
  });

  notifyCityAdminsInventoryQueuedAsync({
    cityId: Number(project.city_id),
    builderName: scope.name,
    projectName: String(project.name),
    summary: `New unit proposed: ${input.unit_number} (${input.unit_type})`,
    requestId: Number(created.id),
  });

  return {
    change_request: formatChangeRequest(created),
    message: 'New unit proposed. Pending admin verification.',
  };
}

export async function proposeBulkPriceChange(
  scope: BuilderScope,
  input: BulkPriceChangeInput,
  meta: RequestAuditMeta,
) {
  const bulkId = crypto.randomUUID();
  const succeeded: Array<ReturnType<typeof formatChangeRequest>> = [];
  const failed: Array<{ unit_id: number; reason: string }> = [];

  for (const item of input.items) {
    try {
      const unit = await getOwnedPublishedUnit(scope.id, item.unit_id);
      const unitStatus = String(unit.status);
      if (unitStatus === 'booked' || unitStatus === 'sold') {
        failed.push({ unit_id: item.unit_id, reason: 'Unit is booked or sold' });
        continue;
      }
      const currentPrice = num(unit.price);
      if (item.new_price === currentPrice) {
        failed.push({ unit_id: item.unit_id, reason: 'New price equals current price' });
        continue;
      }

      const created = await withTransaction(async (trx) => {
        await trx('unit_change_requests')
          .where({ unit_id: item.unit_id, change_type: 'price', status: 'pending' })
          .update({ status: 'superseded', superseded_at: new Date() });

        const [row] = await trx('unit_change_requests')
          .insert({
            project_id: Number(unit.project_id),
            builder_id: scope.id,
            city_id: Number(unit.city_id),
            unit_id: item.unit_id,
            unit_number: String(unit.unit_number),
            change_type: 'price',
            old_value: JSON.stringify({ price: currentPrice }),
            new_value: JSON.stringify({ price: item.new_price }),
            bulk_id: bulkId,
            notes: input.notes ?? null,
            status: 'pending',
          })
          .returning('*');

        return row as Record<string, unknown>;
      });

      succeeded.push(formatChangeRequest(created));
    } catch (err) {
      failed.push({
        unit_id: item.unit_id,
        reason: err instanceof Error ? err.message : 'Unable to process unit',
      });
    }
  }

  if (succeeded.length > 0) {
    await db('audit_logs').insert({
      user_type: 'builder',
      user_id: scope.id,
      entity_type: 'unit_change_request',
      entity_id: succeeded[0]!.id,
      action: 'bulk_create',
      new_value: JSON.stringify({ bulk_id: bulkId, succeeded_count: succeeded.length, failed_count: failed.length }),
      ip_address: meta.ipAddress ?? null,
      user_agent: meta.userAgent ?? null,
    });
  }

  return {
    bulk_id: bulkId,
    succeeded_count: succeeded.length,
    failed_count: failed.length,
    succeeded,
    failed,
    message: `${succeeded.length} price change(s) proposed.${failed.length > 0 ? ` ${failed.length} skipped.` : ''}`,
  };
}

export async function listBuilderChangeRequests(
  scope: BuilderScope,
  query: ListChangeRequestsQuery,
) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const offset = (page - 1) * limit;

  const base = db('unit_change_requests as r')
    .join('projects as p', 'p.id', 'r.project_id')
    .where('r.builder_id', scope.id)
    .whereNull('p.deleted_at');

  if (query.project_id && query.project_id !== 'all') {
    const pid = Number(query.project_id);
    if (Number.isInteger(pid) && pid > 0) base.where('r.project_id', pid);
  }
  if (query.change_type && query.change_type !== 'all') {
    base.where('r.change_type', query.change_type);
  }
  if (query.status && query.status !== 'all') {
    base.where('r.status', query.status);
  }
  if (query.search) {
    const pat = `%${query.search}%`;
    base.where((qb) => {
      qb.whereILike('r.unit_number', pat).orWhereILike('p.name', pat);
    });
  }
  if (query.from) {
    base.where('r.submitted_at', '>=', `${query.from}T00:00:00Z`);
  }
  if (query.to) {
    base.where('r.submitted_at', '<=', `${query.to}T23:59:59Z`);
  }

  const [countRow, rows] = (await Promise.all([
    base.clone().count('* as cnt').first(),
    base
      .clone()
      .select('r.*', 'p.name as project_name', 'p.project_code')
      .orderBy('r.submitted_at', 'desc')
      .limit(limit)
      .offset(offset),
  ])) as [{ cnt?: unknown } | undefined, Array<Record<string, unknown>>];

  const total = num(countRow?.cnt);
  return {
    change_requests: rows.map(formatChangeRequest),
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getBuilderChangeRequestDetail(scope: BuilderScope, requestId: number) {
  const row = await db('unit_change_requests as r')
    .join('projects as p', 'p.id', 'r.project_id')
    .where('r.id', requestId)
    .select('r.*', 'p.name as project_name', 'p.project_code')
    .first();

  if (!row) {
    throw new NotFoundError('Change request not found.');
  }
  if (Number(row.builder_id) !== scope.id) {
    throw new ForbiddenError('You do not have access to this change request.');
  }

  return formatChangeRequest(row as Record<string, unknown>);
}

export async function cancelBuilderChangeRequest(
  scope: BuilderScope,
  requestId: number,
  meta: RequestAuditMeta,
) {
  const row = await db('unit_change_requests').where({ id: requestId }).first();
  if (!row) {
    throw new NotFoundError('Change request not found.');
  }
  if (Number(row.builder_id) !== scope.id) {
    throw new ForbiddenError('You do not have access to this change request.');
  }
  if (String(row.status) !== 'pending') {
    throw new ConflictError(`Cannot cancel a change request that is already ${String(row.status)}.`);
  }

  const [updated] = await db('unit_change_requests')
    .where({ id: requestId })
    .update({
      status: 'cancelled',
      cancelled_at: new Date(),
      cancelled_by: scope.name,
    })
    .returning('*');

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'unit_change_request',
    entity_id: requestId,
    action: 'cancel',
    old_value: JSON.stringify({ status: 'pending' }),
    new_value: JSON.stringify({ status: 'cancelled' }),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  return {
    change_request: formatChangeRequest(updated as Record<string, unknown>),
    message: 'Pending change cancelled.',
  };
}
