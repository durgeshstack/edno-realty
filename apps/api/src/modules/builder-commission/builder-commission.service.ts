import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import {
  resolveBuilderScope,
  type BuilderScope,
} from '../builder-dashboard/builder-dashboard.service.js';
import type { ListBuilderCommissionQuery } from './builder-commission.schema.js';

export { resolveBuilderScope };
export type { BuilderScope };

export interface RequestAuditMeta {
  ipAddress?: string;
  userAgent?: string;
}

const STATUS_DISPLAY: Record<string, string> = {
  pending: 'Pending Payment',
  partial: 'Partially Paid',
  received: 'Paid to Company',
  reversed: 'Reversed',
};

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'string' && v) return v;
  return new Date().toISOString();
}

function toDateStr(v: unknown): string | null {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'string' && v) return v.slice(0, 10);
  return null;
}

function buildFilteredQuery(scope: BuilderScope, query: ListBuilderCommissionQuery) {
  const base = db('builder_commissions as bc')
    .join('bookings as b', 'b.id', 'bc.booking_id')
    .join('projects as p', 'p.id', 'bc.project_id')
    .where('bc.builder_id', scope.id)
    .whereNull('p.deleted_at');

  if (query.status && query.status !== 'all') {
    base.where('bc.status', query.status);
  }
  if (query.pending_only) {
    base.whereIn('bc.status', ['pending', 'partial']);
  }
  if (query.project_id && query.project_id !== 'all') {
    const pid = Number(query.project_id);
    if (Number.isInteger(pid) && pid > 0) {
      base.where('bc.project_id', pid);
    }
  }
  if (query.from) {
    base.where('bc.received_date', '>=', query.from);
  }
  if (query.to) {
    base.where('bc.received_date', '<=', query.to);
  }
  if (query.search) {
    const pat = `%${query.search}%`;
    base.where((qb) => {
      qb.whereILike('b.booking_code', pat)
        .orWhereILike('p.name', pat)
        .orWhereILike('bc.payment_reference', pat);
    });
  }

  return base;
}

function formatCommissionDetail(r: Record<string, unknown>) {
  const st = String(r.status);
  const payable = num(r.expected_amount);
  const paidGross = num(r.received_amount);
  const tdsDeducted = num(r.tds_deducted);
  const netCashPaid = st === 'received' || paidGross > 0 ? Math.max(0, paidGross - tdsDeducted) : null;
  const outstanding = st === 'reversed' ? 0 : Math.max(0, payable - paidGross);
  const baseAmount = num(r.base_amount_snapshot ?? r.agreement_value);
  const rate = num(r.builder_commission_percent);

  return {
    id: Number(r.id),
    booking: {
      id: Number(r.booking_id),
      booking_code: String(r.booking_code),
      booking_date: toDateStr(r.booking_date),
      status: String(r.booking_status),
      view_link: `/builder/bookings/${Number(r.booking_id)}`,
    },
    project: {
      id: Number(r.project_id),
      project_code: String(r.project_code),
      name: String(r.project_name),
    },
    calculation: {
      commission_percent: rate,
      commission_percent_source: r.project_commission_percent !== null ? 'project' : 'builder_default',
      base_amount: baseAmount,
      base_type: 'agreement_value',
      commission_payable: payable,
    },
    payment: {
      paid_to_company: paidGross,
      tds_deducted: tdsDeducted,
      tds_rate_percent: paidGross > 0 && tdsDeducted > 0 ? Number(((tdsDeducted / paidGross) * 100).toFixed(2)) : 0,
      net_cash_paid: netCashPaid,
      outstanding,
      paid_on: toDateStr(r.received_date),
      payment_reference: r.payment_reference ? String(r.payment_reference) : null,
    },
    status: st,
    status_display: STATUS_DISPLAY[st] ?? st,
    calculated_at: toIso(r.created_at),
    paid_at: r.received_date ? toDateStr(r.received_date) : null,
    reversal_info:
      st === 'reversed'
        ? {
            reason: r.cancellation_reason ? String(r.cancellation_reason) : 'Booking cancelled',
            reversed_at: toIso(r.updated_at),
            reversal_amount: payable,
            refund_note: 'Refund from company if paid earlier',
          }
        : null,
    actions_available: {
      can_view_booking: true,
      can_edit: false,
      can_enter_payment: false,
    },
  };
}

export async function getBuilderCommissionSummary(scope: BuilderScope) {
  const rows = (await db('builder_commissions')
    .where({ builder_id: scope.id })
    .select('status', 'expected_amount', 'received_amount', 'tds_deducted')) as Array<
    Record<string, unknown>
  >;

  let totalPayable = 0;
  let paidToCompany = 0;
  let outstanding = 0;
  let reversed = 0;
  let tdsDeducted = 0;

  for (const r of rows) {
    const st = String(r.status);
    const exp = num(r.expected_amount);
    const rec = num(r.received_amount);
    const tds = num(r.tds_deducted);

    if (st === 'reversed') {
      reversed += exp;
    } else {
      totalPayable += exp;
      if (st === 'received') {
        paidToCompany += rec;
        tdsDeducted += tds;
      } else if (st === 'pending' || st === 'partial') {
        paidToCompany += rec;
        tdsDeducted += tds;
        outstanding += Math.max(0, exp - rec);
      }
    }
  }

  return {
    builder_id: scope.id,
    total_payable: totalPayable,
    paid_to_company: paidToCompany,
    outstanding,
    reversed,
    tds_deducted: tdsDeducted,
    net_cash_paid: Math.max(0, paidToCompany - tdsDeducted),
  };
}

export async function listBuilderCommissions(
  scope: BuilderScope,
  query: ListBuilderCommissionQuery,
) {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const offset = (page - 1) * limit;

  const base = buildFilteredQuery(scope, query);

  const listQb = base
    .clone()
    .select(
      'bc.*',
      'b.booking_code',
      'b.booking_date',
      'b.agreement_value',
      'b.status as booking_status',
      'b.cancellation_reason',
      'p.name as project_name',
      'p.project_code',
      'p.builder_commission_percent as project_commission_percent',
    );

  if (query.sort === 'highest_payable') {
    listQb.orderBy('bc.expected_amount', 'desc');
  } else if (query.sort === 'outstanding_first') {
    listQb.orderByRaw(
      "CASE WHEN bc.status IN ('pending', 'partial') THEN 0 WHEN bc.status = 'received' THEN 1 ELSE 2 END ASC, bc.created_at DESC",
    );
  } else {
    listQb.orderBy('bc.created_at', 'desc').orderBy('bc.id', 'desc');
  }

  const [countRow, rows] = (await Promise.all([
    base.clone().count('* as cnt').first(),
    listQb.limit(limit).offset(offset),
  ])) as [{ cnt?: unknown } | undefined, Array<Record<string, unknown>>];

  const total = num(countRow?.cnt);
  return {
    commissions: rows.map(formatCommissionDetail),
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getBuilderCommissionDetail(scope: BuilderScope, commissionId: number) {
  const row = await db('builder_commissions as bc')
    .join('bookings as b', 'b.id', 'bc.booking_id')
    .join('projects as p', 'p.id', 'bc.project_id')
    .where('bc.id', commissionId)
    .select(
      'bc.*',
      'b.booking_code',
      'b.booking_date',
      'b.agreement_value',
      'b.status as booking_status',
      'b.cancellation_reason',
      'p.name as project_name',
      'p.project_code',
      'p.builder_commission_percent as project_commission_percent',
    )
    .first();

  if (!row) {
    throw new NotFoundError('Commission record not found.');
  }
  if (Number(row.builder_id) !== scope.id) {
    throw new ForbiddenError('You do not have access to this commission record.');
  }

  return formatCommissionDetail(row as Record<string, unknown>);
}

export async function getBuilderCommissionByBooking(scope: BuilderScope, bookingId: number) {
  const booking = await db('bookings as b')
    .join('projects as p', 'p.id', 'b.project_id')
    .where('b.id', bookingId)
    .select('b.id', 'p.builder_id')
    .first();

  if (!booking) {
    throw new NotFoundError('Booking not found.');
  }
  if (Number(booking.builder_id) !== scope.id) {
    throw new ForbiddenError('You do not have access to this booking.');
  }

  const row = await db('builder_commissions as bc')
    .join('bookings as b', 'b.id', 'bc.booking_id')
    .join('projects as p', 'p.id', 'bc.project_id')
    .where('bc.booking_id', bookingId)
    .where('bc.builder_id', scope.id)
    .select(
      'bc.*',
      'b.booking_code',
      'b.booking_date',
      'b.agreement_value',
      'b.status as booking_status',
      'b.cancellation_reason',
      'p.name as project_name',
      'p.project_code',
      'p.builder_commission_percent as project_commission_percent',
    )
    .first();

  if (!row) {
    throw new NotFoundError('Commission record not found for this booking.');
  }

  return formatCommissionDetail(row as Record<string, unknown>);
}

export async function getBuilderCommissionFilters(scope: BuilderScope) {
  const projects = await db('projects')
    .where({ builder_id: scope.id })
    .whereNull('deleted_at')
    .select('id', 'name')
    .orderBy('name', 'asc');

  return {
    projects: (projects as Array<Record<string, unknown>>).map((p) => ({
      id: Number(p.id),
      name: String(p.name),
    })),
    statuses: Object.entries(STATUS_DISPLAY).map(([value, label]) => ({ value, label })),
  };
}

function csvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportBuilderCommissions(
  scope: BuilderScope,
  query: ListBuilderCommissionQuery,
  meta: RequestAuditMeta,
) {
  const base = buildFilteredQuery(scope, query);
  const rows = (await base
    .clone()
    .select(
      'bc.*',
      'b.booking_code',
      'b.booking_date',
      'b.agreement_value',
      'b.status as booking_status',
      'b.cancellation_reason',
      'p.name as project_name',
      'p.project_code',
      'p.builder_commission_percent as project_commission_percent',
    )
    .orderBy('bc.created_at', 'desc')
    .limit(2000)) as Array<Record<string, unknown>>;

  const headers = [
    'Booking Code',
    'Project',
    'Agreement Value',
    'Commission %',
    'Commission Payable',
    'Paid to Company',
    'TDS Deducted',
    'Net Cash Paid',
    'Outstanding',
    'Paid On',
    'Payment Reference',
    'Status',
  ];

  const lines = [headers.map(csvCell).join(',')];
  for (const r of rows) {
    const item = formatCommissionDetail(r);
    lines.push(
      [
        item.booking.booking_code,
        item.project.name,
        item.calculation.base_amount,
        item.calculation.commission_percent,
        item.calculation.commission_payable,
        item.payment.paid_to_company,
        item.payment.tds_deducted,
        item.payment.net_cash_paid ?? '',
        item.payment.outstanding,
        item.payment.paid_on ?? '',
        item.payment.payment_reference ?? '',
        item.status_display,
      ]
        .map(csvCell)
        .join(','),
    );
  }

  await db('audit_logs').insert({
    user_type: 'builder',
    user_id: scope.id,
    entity_type: 'report_export',
    entity_id: scope.id,
    action: 'export',
    new_value: JSON.stringify({ exported_count: rows.length, module: 'builder_commission' }),
    ip_address: meta.ipAddress ?? null,
    user_agent: meta.userAgent ?? null,
  });

  const safeName = scope.name.replace(/[^a-zA-Z0-9]/g, '');
  const today = new Date().toISOString().slice(0, 10);
  return {
    filename: `CommissionPayable_${safeName || 'Builder'}_${today}.csv`,
    content: `\uFEFF${lines.join('\r\n')}`,
  };
}
