import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import { ForbiddenError, NotFoundError } from '../../core/errors/index.js';
import {
  mapPartnerCommissionStatus,
} from '../partner-bookings/partner-bookings.service.js';
import type { PartnerScope } from '../partner-dashboard/partner-dashboard.service.js';

export const LEDGER_ENTRY_TYPE_LABELS: Record<string, string> = {
  monthly_advance: 'Monthly Advance',
  quarterly_true_up: 'Quarterly True-Up',
  base_commission: 'Base Commission',
  slab_flat_bonus: 'Slab Bonus',
  extra_rate_bonus: 'Extra Rate Bonus',
  campaign_flat_bonus: 'Campaign Bonus',
  campaign_extra_rate: 'Campaign Bonus (%)',
  reversal: 'Reversal',
  clawback: 'Clawback',
};

export function mapLedgerEntryType(entryType: string): string {
  return LEDGER_ENTRY_TYPE_LABELS[entryType] ?? entryType.replace(/_/g, ' ');
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

function toDateStr(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return v ? String(v).slice(0, 10) : '';
}

function formatRuleName(projectName: unknown, partnerCategory: unknown, slabPeriod: unknown): string {
  const proj = projectName ? String(projectName) : 'Project';
  const cat = partnerCategory ? String(partnerCategory).replace(/_/g, ' ') : 'Partner';
  const period = slabPeriod ? String(slabPeriod).replace(/_/g, ' ') : 'Monthly';
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return `${proj} — ${cap(cat)} ${cap(period)}`;
}

export async function getPartnerCommissionSummary(scope: PartnerScope) {
  const [commRows, clawbackRow] = await Promise.all([
    db('partner_commissions')
      .where({ partner_id: scope.id })
      .select('status', 'total_amount'),
    db('commission_clawbacks')
      .where({ partner_id: scope.id, status: 'pending' })
      .select(db.raw('COALESCE(SUM(COALESCE(NULLIF(clawback_amount, 0), amount)), 0) as total_clawback'))
      .first(),
  ]);

  let totalEarned = 0;
  let payable = 0;
  let paid = 0;
  let payableCount = 0;
  let paidCount = 0;
  let reversedCount = 0;
  let clawbackCount = 0;

  for (const row of commRows) {
    const amt = num(row.total_amount);
    const st = String(row.status);
    if (st === 'calculated' || st === 'payable' || st === 'paid') {
      totalEarned += amt;
    }
    if (st === 'payable') {
      payable += amt;
      payableCount += 1;
    } else if (st === 'paid') {
      paid += amt;
      paidCount += 1;
    } else if (st === 'reversed') {
      reversedCount += 1;
    } else if (st === 'clawback_pending') {
      clawbackCount += 1;
    }
  }

  const clawbackPending = num(clawbackRow?.total_clawback);
  const availableForPayout = Math.max(0, payable - clawbackPending);

  return {
    partner_id: scope.id,
    total_earned: totalEarned,
    payable,
    paid,
    clawback_pending: clawbackPending,
    available_for_payout: availableForPayout,
    commission_count: {
      total: commRows.length,
      payable: payableCount,
      paid: paidCount,
      reversed: reversedCount,
      clawback: clawbackCount,
    },
    generated_at: new Date().toISOString(),
  };
}

export async function listPartnerCommissionsByBooking(
  scope: PartnerScope,
  query: {
    search?: string;
    status?: string;
    project_id?: number;
    date_from?: string;
    date_to?: string;
    page: number;
    limit: number;
    sort_by: 'calculated_at' | 'total_amount';
    sort_order: 'asc' | 'desc';
  },
) {
  const offset = (query.page - 1) * query.limit;

  const base = db('partner_commissions as pc')
    .join('bookings as b', 'b.id', 'pc.booking_id')
    .join('projects as p', 'p.id', 'b.project_id')
    .where('pc.partner_id', scope.id);

  const apply = (qb: Knex.QueryBuilder) => {
    let q = qb;
    if (query.status && query.status !== 'all') {
      const normalized = query.status === 'pending' ? 'calculated' : query.status;
      q = q.where('pc.status', normalized);
    }
    if (query.project_id) {
      q = q.where('b.project_id', query.project_id);
    }
    if (query.date_from) {
      q = q.whereRaw('COALESCE(pc.calculated_at, pc.created_at) >= ?', [`${query.date_from}T00:00:00Z`]);
    }
    if (query.date_to) {
      q = q.whereRaw('COALESCE(pc.calculated_at, pc.created_at) <= ?', [`${query.date_to}T23:59:59Z`]);
    }
    if (query.search?.trim()) {
      const safe = `%${query.search.trim()}%`;
      q = q.where((sub) => {
        sub.whereILike('b.booking_code', safe).orWhereILike('p.name', safe);
      });
    }
    return q;
  };

  const countRow = await apply(base.clone()).count('* as cnt').first();
  const total = num(countRow?.cnt);

  const sortExpr =
    query.sort_by === 'total_amount'
      ? 'pc.total_amount'
      : db.raw('COALESCE(pc.calculated_at, pc.created_at)');

  const rows = await apply(base.clone())
    .select(
      'pc.id',
      'pc.booking_id',
      'pc.applicable_rate',
      'pc.base_commission_amount',
      'pc.calculated_amount',
      'pc.flat_bonus_amount',
      'pc.extra_rate_bonus_amount',
      'pc.campaign_bonus_amount',
      'pc.bonus_amount',
      'pc.total_amount',
      'pc.status',
      'pc.calculated_at',
      'pc.created_at',
      'pc.paid_at',
      'b.booking_code',
      'b.agreement_value',
      'p.id as project_id',
      'p.name as project_name',
    )
    .orderBy(sortExpr, query.sort_order)
    .limit(query.limit)
    .offset(offset);

  return {
    data: rows.map((r: Record<string, unknown>) => {
      const baseComm = num(r.base_commission_amount) || num(r.calculated_amount);
      const flatBonus = num(r.flat_bonus_amount) || num(r.bonus_amount);
      const extraRateBonus = num(r.extra_rate_bonus_amount);
      const campaignBonus = num(r.campaign_bonus_amount);

      return {
        id: Number(r.id),
        booking: {
          id: Number(r.booking_id),
          booking_code: String(r.booking_code ?? ''),
        },
        project: {
          id: Number(r.project_id),
          name: String(r.project_name ?? 'Project'),
        },
        agreement_value: num(r.agreement_value),
        applicable_rate: num(r.applicable_rate),
        base_commission_amount: baseComm,
        flat_bonus_amount: flatBonus,
        extra_rate_bonus_amount: extraRateBonus,
        campaign_bonus_amount: campaignBonus,
        total_amount: num(r.total_amount),
        status: String(r.status),
        status_display: mapPartnerCommissionStatus(String(r.status)),
        calculated_at: toIso(r.calculated_at ?? r.created_at),
        paid_at: r.paid_at ? toIso(r.paid_at) : null,
      };
    }),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

async function buildCommissionDetailPayload(pcRow: Record<string, unknown>, scope: PartnerScope) {
  const commissionId = Number(pcRow.id);
  const bookingId = Number(pcRow.booking_id);

  const [ledgerRows, allocRow, clawbackRow] = await Promise.all([
    db('partner_commission_ledger')
      .where({ partner_id: scope.id, booking_id: bookingId })
      .select('id', 'entry_type', 'entry_date', 'amount', 'rate_applied', 'notes')
      .orderBy('entry_date', 'asc')
      .orderBy('id', 'asc'),
    db('partner_payout_allocations as ppa')
      .join('partner_payouts as pp', 'pp.id', 'ppa.payout_id')
      .where('ppa.partner_commission_id', commissionId)
      .whereIn('ppa.status', ['reserved', 'paid'])
      .select('pp.id as payout_id', 'pp.payout_code', 'pp.status as payout_status', 'pp.paid_at')
      .orderBy('ppa.created_at', 'desc')
      .first(),
    db('commission_clawbacks')
      .where({ partner_commission_id: commissionId, partner_id: scope.id })
      .select('id', 'amount', 'clawback_amount', 'reason', 'status', 'applied_to_payout_id', 'created_at')
      .orderBy('created_at', 'desc')
      .first(),
  ]);

  const rawSnapshot =
    pcRow.calculation_snapshot && typeof pcRow.calculation_snapshot === 'object'
      ? (pcRow.calculation_snapshot as Record<string, unknown>)
      : {};

  const baseComm = num(pcRow.base_commission_amount) || num(pcRow.calculated_amount);
  const flatBonus = num(pcRow.flat_bonus_amount) || num(pcRow.bonus_amount);
  const extraRateBonus = num(pcRow.extra_rate_bonus_amount);
  const campaignBonus = num(pcRow.campaign_bonus_amount);

  const payoutStatus = allocRow
    ? String(allocRow.payout_status)
    : String(pcRow.status) === 'paid'
      ? 'paid'
      : 'pending_payout';

  return {
    id: commissionId,
    booking: {
      id: bookingId,
      booking_code: String(pcRow.booking_code ?? ''),
      booking_date: toDateStr(pcRow.booking_date),
      agreement_value: num(pcRow.agreement_value),
    },
    project: {
      id: Number(pcRow.project_id),
      name: String(pcRow.project_name ?? 'Project'),
      builder: {
        id: Number(pcRow.builder_id),
        name: String(pcRow.builder_name ?? 'Builder'),
      },
    },
    breakdown: {
      base_commission_amount: baseComm,
      flat_bonus_amount: flatBonus,
      extra_rate_bonus_amount: extraRateBonus,
      campaign_bonus_amount: campaignBonus,
      total_amount: num(pcRow.total_amount),
    },
    rule_snapshot: {
      commission_rule_code: String(pcRow.rule_code ?? rawSnapshot.rule_code ?? ''),
      rule_name: formatRuleName(pcRow.project_name, pcRow.rule_partner_category, pcRow.rule_slab_period),
      commission_base_type: String(
        pcRow.commission_base_type_snapshot ?? pcRow.rule_commission_base ?? 'agreement_value',
      ),
      commission_base_amount: num(pcRow.commission_base_amount_snapshot ?? pcRow.base_amount),
      rate_percent: num(pcRow.rate_percent_snapshot ?? pcRow.applicable_rate),
      flat_bonus_amount: num(pcRow.flat_bonus_snapshot ?? flatBonus),
      extra_rate_bonus: num(pcRow.extra_rate_bonus_snapshot ?? extraRateBonus),
      evaluation_period: String(pcRow.evaluation_period_snapshot ?? pcRow.rule_slab_period ?? 'monthly'),
      slab_calculation_type: String(
        pcRow.slab_calculation_type_snapshot ?? pcRow.rule_slab_calculation_type ?? 'all_units',
      ),
      slab_unlocked: (rawSnapshot.slab_unlocked as Record<string, unknown> | undefined) ?? null,
    },
    ledger_entries: ledgerRows.map((l: Record<string, unknown>) => ({
      id: Number(l.id),
      entry_type: String(l.entry_type),
      entry_type_display: mapLedgerEntryType(String(l.entry_type)),
      entry_date: toDateStr(l.entry_date),
      amount: num(l.amount),
      rate_applied: l.rate_applied !== null && l.rate_applied !== undefined ? num(l.rate_applied) : null,
      notes: l.notes ? String(l.notes) : null,
    })),
    status: String(pcRow.status),
    status_display: mapPartnerCommissionStatus(String(pcRow.status)),
    calculated_at: toIso(pcRow.calculated_at ?? pcRow.created_at),
    payable_at: pcRow.payable_at ? toIso(pcRow.payable_at) : null,
    paid_at: pcRow.paid_at ? toIso(pcRow.paid_at) : null,
    payout_info: {
      status: payoutStatus,
      payout_id: allocRow ? Number(allocRow.payout_id) : null,
      payout_code: allocRow?.payout_code ? String(allocRow.payout_code) : null,
      paid_at: allocRow?.paid_at ? toIso(allocRow.paid_at) : pcRow.paid_at ? toIso(pcRow.paid_at) : null,
    },
    clawback: clawbackRow
      ? {
          id: Number(clawbackRow.id),
          amount: num(clawbackRow.clawback_amount) || num(clawbackRow.amount),
          reason: String(clawbackRow.reason ?? 'Booking cancelled'),
          status: String(clawbackRow.status),
          applied_to_payout_id: clawbackRow.applied_to_payout_id ? Number(clawbackRow.applied_to_payout_id) : null,
          created_at: toIso(clawbackRow.created_at),
        }
      : null,
    actions_available: {
      can_view_booking: true,
      can_view_payouts: true,
      can_edit: false,
      can_request_payout: false,
    },
  };
}

function baseCommissionDetailQuery() {
  return db('partner_commissions as pc')
    .join('bookings as b', 'b.id', 'pc.booking_id')
    .join('projects as p', 'p.id', 'b.project_id')
    .join('builders as bd', 'bd.id', 'p.builder_id')
    .leftJoin('commission_rules as cr', 'cr.id', 'pc.commission_rule_id')
    .select(
      'pc.*',
      'b.booking_code',
      'b.booking_date',
      'b.agreement_value',
      'p.id as project_id',
      'p.name as project_name',
      'bd.id as builder_id',
      'bd.name as builder_name',
      'cr.rule_code',
      'cr.partner_category as rule_partner_category',
      'cr.slab_period as rule_slab_period',
      'cr.slab_calculation_type as rule_slab_calculation_type',
      'cr.commission_base as rule_commission_base',
    );
}

export async function getPartnerCommissionDetail(scope: PartnerScope, commissionId: number) {
  const row = await baseCommissionDetailQuery().where('pc.id', commissionId).first();
  if (!row) {
    throw new NotFoundError('Commission not found.');
  }
  if (Number(row.partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this commission.");
  }
  return buildCommissionDetailPayload(row, scope);
}

export async function getPartnerCommissionByBookingId(scope: PartnerScope, bookingId: number) {
  const booking = await db('bookings').where({ id: bookingId }).select('id', 'partner_id').first();
  if (!booking) {
    throw new NotFoundError('Booking not found.');
  }
  if (Number(booking.partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this commission.");
  }

  const row = await baseCommissionDetailQuery()
    .where('pc.booking_id', bookingId)
    .where('pc.partner_id', scope.id)
    .orderBy('pc.created_at', 'desc')
    .first();

  if (!row) {
    throw new NotFoundError('Commission not found for this booking.');
  }
  return buildCommissionDetailPayload(row, scope);
}

export async function listPartnerCommissionLedger(
  scope: PartnerScope,
  query: {
    search?: string;
    entry_type?: string;
    booking_id?: number;
    period_year?: number;
    period_quarter?: number;
    date_from?: string;
    date_to?: string;
    page: number;
    limit: number;
    sort_by: 'entry_date' | 'amount';
    sort_order: 'asc' | 'desc';
  },
) {
  const offset = (query.page - 1) * query.limit;

  const base = db('partner_commission_ledger as pcl')
    .leftJoin('bookings as b', 'b.id', 'pcl.booking_id')
    .where('pcl.partner_id', scope.id);

  const apply = (qb: Knex.QueryBuilder) => {
    let q = qb;
    if (query.entry_type && query.entry_type !== 'all') {
      q = q.where('pcl.entry_type', query.entry_type);
    }
    if (query.booking_id) {
      q = q.where('pcl.booking_id', query.booking_id);
    }
    if (query.period_year) {
      q = q.where('pcl.period_year', query.period_year);
    }
    if (query.period_quarter) {
      q = q.where('pcl.period_quarter', query.period_quarter);
    }
    if (query.date_from) {
      q = q.where('pcl.entry_date', '>=', query.date_from);
    }
    if (query.date_to) {
      q = q.where('pcl.entry_date', '<=', query.date_to);
    }
    if (query.search?.trim()) {
      const safe = `%${query.search.trim()}%`;
      q = q.where((sub) => {
        sub.whereILike('b.booking_code', safe).orWhereILike('pcl.notes', safe);
      });
    }
    return q;
  };

  const countRow = await apply(base.clone()).count('* as cnt').first();
  const total = num(countRow?.cnt);

  const sortCol = query.sort_by === 'amount' ? 'pcl.amount' : 'pcl.entry_date';

  const rows = await apply(base.clone())
    .select(
      'pcl.id',
      'pcl.entry_type',
      'pcl.entry_date',
      'pcl.amount',
      'pcl.rate_applied',
      'pcl.period_type',
      'pcl.period_year',
      'pcl.period_quarter',
      'pcl.period_month',
      'pcl.booking_id',
      'pcl.notes',
      'b.booking_code',
    )
    .orderBy(sortCol, query.sort_order)
    .orderBy('pcl.id', query.sort_order)
    .limit(query.limit)
    .offset(offset);

  // Compute running balance chronologically over the partner's ledger entries
  const balanceMap = new Map<number, number>();
  const allPartnerEntries = await db('partner_commission_ledger')
    .where({ partner_id: scope.id })
    .select('id', 'amount')
    .orderBy('entry_date', 'asc')
    .orderBy('id', 'asc');
  let cumulative = 0;
  for (const entry of allPartnerEntries) {
    cumulative += num(entry.amount);
    balanceMap.set(Number(entry.id), Math.round(cumulative * 100) / 100);
  }

  return {
    data: rows.map((r: Record<string, unknown>) => ({
      id: Number(r.id),
      entry_type: String(r.entry_type),
      entry_type_display: mapLedgerEntryType(String(r.entry_type)),
      entry_date: toDateStr(r.entry_date),
      amount: num(r.amount),
      running_balance: balanceMap.get(Number(r.id)) ?? 0,
      rate_applied: r.rate_applied !== null && r.rate_applied !== undefined ? num(r.rate_applied) : null,
      period_type: r.period_type ? String(r.period_type) : null,
      period_year: r.period_year ? Number(r.period_year) : null,
      period_quarter: r.period_quarter ? Number(r.period_quarter) : null,
      period_month: r.period_month ? Number(r.period_month) : null,
      booking: r.booking_id
        ? {
            id: Number(r.booking_id),
            booking_code: String(r.booking_code ?? ''),
          }
        : null,
      notes: r.notes ? String(r.notes) : null,
    })),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listPartnerQuarterlyTrueUps(
  scope: PartnerScope,
  query: {
    period_year?: number;
    period_quarter?: number;
    status?: string;
    page: number;
    limit: number;
  },
) {
  const offset = (query.page - 1) * query.limit;

  const base = db('quarterly_true_ups as qtu')
    .join('commission_rules as cr', 'cr.id', 'qtu.commission_rule_id')
    .join('projects as p', 'p.id', 'cr.project_id')
    .where('qtu.partner_id', scope.id);

  const apply = (qb: Knex.QueryBuilder) => {
    let q = qb;
    if (query.period_year) q = q.where('qtu.period_year', query.period_year);
    if (query.period_quarter) q = q.where('qtu.period_quarter', query.period_quarter);
    if (query.status && query.status !== 'all') {
      q = q.where('qtu.status', query.status);
    }
    return q;
  };

  const countRow = await apply(base.clone()).count('* as cnt').first();
  const total = num(countRow?.cnt);

  const rows = await apply(base.clone())
    .select(
      'qtu.*',
      'cr.rule_code',
      'cr.partner_category',
      'cr.slab_period',
      'p.name as project_name',
    )
    .orderBy('qtu.period_year', 'desc')
    .orderBy('qtu.period_quarter', 'desc')
    .orderBy('qtu.id', 'desc')
    .limit(query.limit)
    .offset(offset);

  return {
    data: rows.map((r: Record<string, unknown>) => ({
      id: Number(r.id),
      period: {
        year: Number(r.period_year),
        quarter: Number(r.period_quarter),
      },
      commission_rule: {
        id: Number(r.commission_rule_id),
        rule_code: String(r.rule_code ?? ''),
        rule_name: formatRuleName(r.project_name, r.partner_category, r.slab_period),
      },
      total_units: Number(r.total_units ?? 0),
      aggregate_base: num(r.aggregate_base),
      slab_unlocked:
        r.slab_unlocked && typeof r.slab_unlocked === 'object'
          ? (r.slab_unlocked as Record<string, unknown>)
          : null,
      components: {
        base_commission_due: num(r.base_commission_due),
        flat_bonus_due: num(r.flat_bonus_due),
        extra_rate_bonus_due: num(r.extra_rate_bonus_due),
        campaign_bonuses_due: num(r.campaign_bonuses_due),
        total_commission_due: num(r.total_commission_due),
      },
      advances_paid: num(r.advances_paid),
      delta_amount: num(r.delta_amount),
      status: String(r.status),
      status_display: mapPartnerCommissionStatus(String(r.status) === 'calculated' ? 'calculated' : String(r.status)),
      calculated_at: toIso(r.calculated_at ?? r.created_at),
      paid_at: r.paid_at ? toIso(r.paid_at) : null,
    })),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listPartnerCampaignBonuses(
  scope: PartnerScope,
  query: {
    campaign_id?: number;
    status?: string;
  },
) {
  const rows = await db('partner_commission_ledger as pcl')
    .join('campaign_bonuses as cb', 'cb.id', 'pcl.campaign_id')
    .where('pcl.partner_id', scope.id)
    .whereIn('pcl.entry_type', ['campaign_flat_bonus', 'campaign_extra_rate'])
    .modify((qb) => {
      if (query.campaign_id) {
        qb.where('cb.id', query.campaign_id);
      }
    })
    .groupBy(
      'cb.id',
      'cb.campaign_code',
      'cb.name',
      'cb.description',
      'cb.bonus_type',
      'cb.bonus_value',
      'cb.applicability',
      'cb.min_units',
      'cb.start_date',
      'cb.end_date',
    )
    .select(
      'cb.id',
      'cb.campaign_code',
      'cb.name',
      'cb.description',
      'cb.bonus_type',
      'cb.bonus_value',
      'cb.applicability',
      'cb.min_units',
      'cb.start_date',
      'cb.end_date',
      db.raw('COALESCE(SUM(pcl.amount), 0) as earned_amount'),
      db.raw('MAX(pcl.entry_date) as applied_at'),
    )
    .orderByRaw('MAX(pcl.entry_date) DESC');

  const mapped = rows
    .map((r: Record<string, unknown>) => {
      const earnedAmount = num(r.earned_amount);
      const status = earnedAmount > 0 ? 'applied' : 'pending';
      return {
        id: Number(r.id),
        campaign_code: String(r.campaign_code ?? ''),
        name: String(r.name ?? ''),
        description: r.description ? String(r.description) : null,
        bonus_type: String(r.bonus_type ?? 'flat'),
        bonus_value: num(r.bonus_value),
        applicability: String(r.applicability ?? 'once_per_partner'),
        min_units: Number(r.min_units ?? 0),
        start_date: toDateStr(r.start_date),
        end_date: toDateStr(r.end_date),
        earned_amount: earnedAmount,
        applied_at: r.applied_at ? toDateStr(r.applied_at) : null,
        status,
      };
    })
    .filter((item) => !query.status || query.status === 'all' || item.status === query.status);

  return {
    data: mapped,
    total: mapped.length,
  };
}

export async function getPartnerCommissionFilters(scope: PartnerScope) {
  const [projects, yearRows, bookingRows, campaignRows] = await Promise.all([
    db('partner_commissions as pc')
      .join('bookings as b', 'b.id', 'pc.booking_id')
      .join('projects as p', 'p.id', 'b.project_id')
      .where('pc.partner_id', scope.id)
      .distinct('p.id', 'p.name')
      .orderBy('p.name', 'asc'),
    db('partner_commission_ledger')
      .where('partner_id', scope.id)
      .whereNotNull('period_year')
      .distinct('period_year')
      .orderBy('period_year', 'desc'),
    db('partner_commission_ledger as pcl')
      .join('bookings as b', 'b.id', 'pcl.booking_id')
      .where('pcl.partner_id', scope.id)
      .distinct('b.id', 'b.booking_code')
      .orderBy('b.booking_code', 'desc')
      .limit(100),
    db('partner_commission_ledger as pcl')
      .join('campaign_bonuses as cb', 'cb.id', 'pcl.campaign_id')
      .where('pcl.partner_id', scope.id)
      .distinct('cb.id', 'cb.name')
      .orderBy('cb.name', 'asc'),
  ]);

  const currentYear = new Date().getUTCFullYear();
  const years = yearRows.map((r: Record<string, unknown>) => Number(r.period_year));
  if (!years.includes(currentYear)) {
    years.unshift(currentYear);
  }

  return {
    projects: projects.map((p: Record<string, unknown>) => ({
      id: Number(p.id),
      name: String(p.name),
    })),
    statuses: [
      { value: 'calculated', label: 'Pending' },
      { value: 'payable', label: 'Payable' },
      { value: 'paid', label: 'Paid' },
      { value: 'reversed', label: 'Reversed' },
      { value: 'clawback_pending', label: 'Clawback Pending' },
    ],
    entry_types: Object.entries(LEDGER_ENTRY_TYPE_LABELS).map(([value, label]) => ({
      value,
      label,
    })),
    period_years: years,
    bookings: bookingRows.map((b: Record<string, unknown>) => ({
      id: Number(b.id),
      booking_code: String(b.booking_code),
    })),
    campaigns: campaignRows.map((c: Record<string, unknown>) => ({
      id: Number(c.id),
      name: String(c.name),
    })),
  };
}
