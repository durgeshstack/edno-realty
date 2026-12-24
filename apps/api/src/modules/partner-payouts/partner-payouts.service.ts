import type { Knex } from 'knex';
import { db } from '../../core/database/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../core/errors/index.js';
import {
  cancelPartnerPayoutTransactional,
  requestPartnerPayoutTransactional,
} from '../accounting/accounting.service.js';
import type { PartnerScope } from '../partner-dashboard/partner-dashboard.service.js';

export const PARTNER_PAYOUT_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending Approval',
  approved: 'Approved — Processing',
  paid: 'Paid',
  cancelled: 'Cancelled',
  failed: 'Failed',
};

export function mapPartnerPayoutStatus(status: string): string {
  return PARTNER_PAYOUT_STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
}

export function maskBankAccountNumber(accountNumber: string | null | undefined): string {
  const clean = (accountNumber ?? '').trim();
  if (!clean) return '—';
  if (clean.length <= 4) return `XXXX${clean}`;
  return `XXXX${clean.slice(-4)}`;
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function toIso(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  return v ? String(v) : new Date().toISOString();
}

function toDateStr(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

async function getPayoutSettings(): Promise<{ minPayoutAmount: number; tdsRatePercent: number }> {
  const rows = await db('settings')
    .whereIn('key', ['booking.min_payout_amount', 'tax.partner_tds_rate_percent'])
    .select('key', 'value');

  let minPayoutAmount = 1000;
  let tdsRatePercent = 2;

  for (const r of rows) {
    const key = String(r.key);
    const val = Number(r.value);
    if (key === 'booking.min_payout_amount' && Number.isFinite(val) && val >= 0) {
      minPayoutAmount = val;
    } else if (key === 'tax.partner_tds_rate_percent' && Number.isFinite(val) && val >= 0) {
      tdsRatePercent = val;
    }
  }

  return { minPayoutAmount, tdsRatePercent };
}

async function getPartnerBankRow(partnerId: number) {
  return db('partners')
    .where({ id: partnerId })
    .select('bank_name', 'bank_account_name', 'bank_account_number', 'bank_ifsc', 'bank_verified')
    .first();
}

export async function getPartnerPayoutSummary(scope: PartnerScope) {
  const [settings, bankRow, payableComms, clawbackRow, payoutRows] = await Promise.all([
    getPayoutSettings(),
    getPartnerBankRow(scope.id),
    db('partner_commissions as pc')
      .join('bookings as b', 'b.id', 'pc.booking_id')
      .join('projects as p', 'p.id', 'b.project_id')
      .where({ 'pc.partner_id': scope.id, 'pc.status': 'payable' })
      .select(
        'pc.id',
        'pc.total_amount',
        'pc.allocated_amount',
        'pc.paid_amount',
        'pc.reversed_amount',
        'b.booking_code',
        'p.name as project_name',
      ),
    db('commission_clawbacks')
      .where({ partner_id: scope.id })
      .whereIn('status', ['pending', 'partially_recovered'])
      .select(
        db.raw(
          'COALESCE(SUM(COALESCE(NULLIF(outstanding_amount, 0), COALESCE(NULLIF(clawback_amount, 0), amount))), 0) as total_clawback',
        ),
      )
      .first(),
    db('partner_payouts')
      .where({ partner_id: scope.id })
      .select('id', 'payout_code', 'status', 'net_amount'),
  ]);

  let payableCommission = 0;
  const itemizedPreview: Array<{
    commission_id: number;
    booking_code: string;
    project_name: string;
    amount: number;
  }> = [];

  for (const c of payableComms) {
    const remaining = Math.max(
      0,
      num(c.total_amount) - num(c.reversed_amount) - num(c.allocated_amount) - num(c.paid_amount),
    );
    if (remaining > 0) {
      payableCommission += remaining;
      itemizedPreview.push({
        commission_id: Number(c.id),
        booking_code: String(c.booking_code ?? ''),
        project_name: String(c.project_name ?? 'Project'),
        amount: remaining,
      });
    }
  }

  const clawbackPending = num(clawbackRow?.total_clawback);
  const availableForPayout = Math.max(0, payableCommission - clawbackPending);

  let pendingPayout = 0;
  let totalPaid = 0;
  let paidCount = 0;
  let activePendingPayout: { id: number; payout_code: string; status: string } | null = null;

  for (const p of payoutRows) {
    const st = String(p.status);
    if (st === 'pending' || st === 'approved') {
      pendingPayout += num(p.net_amount);
      if (!activePendingPayout) {
        activePendingPayout = {
          id: Number(p.id),
          payout_code: String(p.payout_code),
          status: st,
        };
      }
    } else if (st === 'paid') {
      totalPaid += num(p.net_amount);
      paidCount += 1;
    }
  }

  const bankComplete = Boolean(
    bankRow?.bank_name &&
      bankRow?.bank_account_name &&
      bankRow?.bank_account_number &&
      bankRow?.bank_ifsc,
  );
  const bankVerified = Boolean(bankRow?.bank_verified);

  let blockedReason: string | null = null;
  let blockedMessage: string | null = null;

  if (activePendingPayout) {
    blockedReason = 'pending_payout_exists';
    blockedMessage = `You have a pending payout request (${activePendingPayout.payout_code}). Wait for approval or cancel.`;
  } else if (!bankComplete || !bankVerified) {
    blockedReason = 'bank_details_missing';
    blockedMessage = 'Bank details missing or unverified. Update your profile first.';
  } else if (availableForPayout <= 0) {
    blockedReason = 'no_payable';
    blockedMessage = 'No payable amount yet.';
  } else if (availableForPayout < settings.minPayoutAmount) {
    const needed = Math.max(0, settings.minPayoutAmount - availableForPayout);
    blockedReason = 'below_threshold';
    blockedMessage = `Minimum payout: ₹${settings.minPayoutAmount.toLocaleString('en-IN')}. Current: ₹${availableForPayout.toLocaleString('en-IN')}. Need ₹${needed.toLocaleString('en-IN')} more.`;
  }

  return {
    partner_id: scope.id,
    available_for_payout: availableForPayout,
    payable_commission: payableCommission,
    clawback_pending: clawbackPending,
    pending_payout: pendingPayout,
    total_paid: totalPaid,
    total_payouts_count: paidCount,
    min_payout_amount: settings.minPayoutAmount,
    tds_rate_percent: settings.tdsRatePercent,
    can_request_payout: blockedReason === null,
    request_payout_blocked_reason: blockedReason,
    request_payout_blocked_message: blockedMessage,
    active_pending_payout: activePendingPayout,
    bank_details: {
      bank_name: bankRow?.bank_name ? String(bankRow.bank_name) : null,
      account_holder: bankRow?.bank_account_name ? String(bankRow.bank_account_name) : null,
      account_number: maskBankAccountNumber(bankRow?.bank_account_number as string | undefined),
      ifsc: bankRow?.bank_ifsc ? String(bankRow.bank_ifsc) : null,
      verified: bankVerified,
    },
    bank_details_complete: bankComplete && bankVerified,
    itemized_preview: itemizedPreview,
  };
}

export async function listPartnerPayouts(
  scope: PartnerScope,
  query: {
    search?: string;
    status?: string;
    date_from?: string;
    date_to?: string;
    page: number;
    limit: number;
    sort_by: 'requested_at' | 'net_amount';
    sort_order: 'asc' | 'desc';
  },
) {
  const offset = (query.page - 1) * query.limit;

  const base = db('partner_payouts as pp').where('pp.partner_id', scope.id);

  const apply = (qb: Knex.QueryBuilder) => {
    let q = qb;
    if (query.status && query.status !== 'all') {
      q = q.where('pp.status', query.status);
    }
    if (query.date_from) {
      q = q.whereRaw('COALESCE(pp.requested_at, pp.created_at) >= ?', [`${query.date_from}T00:00:00Z`]);
    }
    if (query.date_to) {
      q = q.whereRaw('COALESCE(pp.requested_at, pp.created_at) <= ?', [`${query.date_to}T23:59:59Z`]);
    }
    if (query.search?.trim()) {
      const safe = `%${query.search.trim()}%`;
      q = q.whereILike('pp.payout_code', safe);
    }
    return q;
  };

  const countRow = await apply(base.clone()).count('* as cnt').first();
  const total = num(countRow?.cnt);

  const sortCol =
    query.sort_by === 'net_amount'
      ? 'pp.net_amount'
      : db.raw('COALESCE(pp.requested_at, pp.created_at)');

  const rows = await apply(base.clone())
    .select(
      'pp.id',
      'pp.payout_code',
      'pp.total_amount',
      'pp.clawback_deduction',
      'pp.tds_deduction',
      'pp.net_amount',
      'pp.status',
      'pp.requested_at',
      'pp.created_at',
      'pp.approved_at',
      'pp.paid_at',
      'pp.payment_mode',
      'pp.reference',
    )
    .orderBy(sortCol, query.sort_order)
    .limit(query.limit)
    .offset(offset);

  return {
    data: rows.map((r: Record<string, unknown>) => ({
      id: Number(r.id),
      payout_code: String(r.payout_code),
      total_payable: num(r.total_amount),
      clawback_deduction: num(r.clawback_deduction),
      tds_deduction: num(r.tds_deduction),
      net_amount: num(r.net_amount),
      status: String(r.status),
      status_display: mapPartnerPayoutStatus(String(r.status)),
      requested_at: toIso(r.requested_at ?? r.created_at),
      approved_at: r.approved_at ? toIso(r.approved_at) : null,
      paid_at: r.paid_at ? toIso(r.paid_at) : null,
      payment_mode: r.payment_mode ? String(r.payment_mode) : null,
      payment_reference: r.reference ? String(r.reference) : null,
    })),
    pagination: {
      current_page: query.page,
      per_page: query.limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function requestPartnerPayout(
  scope: PartnerScope,
  actorUserId: number,
  body: { notes?: string },
) {
  const existingPending = await db('partner_payouts')
    .where({ partner_id: scope.id })
    .whereIn('status', ['pending', 'approved'])
    .select('id', 'payout_code', 'status')
    .first();

  if (existingPending) {
    throw new ConflictError(
      `You have a pending payout request (${String(existingPending.payout_code)}). Wait for approval or cancel it first.`,
      'pending_payout_exists',
    );
  }

  const bankRow = await getPartnerBankRow(scope.id);
  const bankComplete = Boolean(
    bankRow?.bank_name &&
      bankRow?.bank_account_name &&
      bankRow?.bank_account_number &&
      bankRow?.bank_ifsc &&
      bankRow?.bank_verified,
  );
  if (!bankComplete) {
    throw new ValidationError('Bank details are missing or unverified. Please update your profile first.');
  }

  const settings = await getPayoutSettings();

  const created = await requestPartnerPayoutTransactional({
    partner_id: scope.id,
    actor_user_id: actorUserId,
    min_payout_threshold: settings.minPayoutAmount,
    partner_tds_percent: settings.tdsRatePercent,
    input: {
      notes: body.notes?.trim() || undefined,
    },
  });

  // Notify accountants (best-effort)
  try {
    const accountants = await db('users as u')
      .join('roles as r', 'r.id', 'u.role_id')
      .where('r.slug', 'accountant')
      .where('u.is_active', true)
      .select('u.id');

    if (accountants.length > 0) {
      await db('notifications').insert(
        accountants.map((acc: Record<string, unknown>) => ({
          user_id: Number(acc.id),
          type: 'payout_requested',
          title: `New Payout Request: ${created.payout_code}`,
          message: `${scope.name} requested a payout of ₹${created.net_amount.toLocaleString('en-IN')}.`,
          data: JSON.stringify({ payout_id: created.id, partner_id: scope.id }),
        })),
      );
    }
  } catch {
    // Non-blocking notification
  }

  return {
    id: created.id,
    payout_code: created.payout_code,
    total_payable: created.total_payable,
    clawback_deduction: created.clawback_deduction,
    tds_deduction: created.tds_deduction,
    net_amount: created.net_amount,
    status: 'pending',
    status_display: mapPartnerPayoutStatus('pending'),
    requested_at: new Date().toISOString(),
    message: 'Payout requested. Accountant will review shortly.',
  };
}

async function fetchOwnedPayoutOrThrow(scope: PartnerScope, payoutId: number) {
  const row = await db('partner_payouts').where({ id: payoutId }).first();
  if (!row) {
    throw new NotFoundError('Payout not found.');
  }
  if (Number(row.partner_id) !== scope.id) {
    throw new ForbiddenError("You don't have access to this payout.");
  }
  return row;
}

export async function getPartnerPayoutDetail(scope: PartnerScope, payoutId: number) {
  const payout = await fetchOwnedPayoutOrThrow(scope, payoutId);
  const settings = await getPayoutSettings();

  const [bankRow, allocRows, clawbackRows] = await Promise.all([
    getPartnerBankRow(scope.id),
    db('partner_payout_allocations as ppa')
      .leftJoin('partner_commissions as pc', 'pc.id', 'ppa.partner_commission_id')
      .leftJoin('bookings as b', 'b.id', 'pc.booking_id')
      .leftJoin('projects as p', 'p.id', 'b.project_id')
      .where('ppa.payout_id', payoutId)
      .select(
        'ppa.source_type',
        'ppa.partner_commission_id',
        'ppa.quarterly_true_up_id',
        'ppa.allocated_amount',
        'b.booking_code',
        'b.agreement_value',
        'p.name as project_name',
      ),
    db('partner_payout_clawback_allocations as ppca')
      .join('commission_clawbacks as cc', 'cc.id', 'ppca.clawback_id')
      .leftJoin('bookings as b', 'b.id', 'cc.booking_id')
      .where('ppca.payout_id', payoutId)
      .select('cc.id', 'ppca.allocated_amount', 'cc.reason', 'b.booking_code'),
  ]);

  const status = String(payout.status);
  const isPaid = status === 'paid';

  return {
    id: Number(payout.id),
    payout_code: String(payout.payout_code),
    status,
    status_display: mapPartnerPayoutStatus(status),
    total_payable: num(payout.total_amount),
    clawback_deduction: num(payout.clawback_deduction),
    tds_deduction: num(payout.tds_deduction),
    tds_rate_percent: settings.tdsRatePercent,
    net_amount: num(payout.net_amount),
    timeline: {
      requested_at: toIso(payout.requested_at ?? payout.created_at),
      approved_at: payout.approved_at ? toIso(payout.approved_at) : null,
      paid_at: payout.paid_at ? toIso(payout.paid_at) : null,
      cancelled_at: payout.cancelled_at ? toIso(payout.cancelled_at) : null,
    },
    bank_details: {
      bank_name: bankRow?.bank_name ? String(bankRow.bank_name) : null,
      account_holder: bankRow?.bank_account_name ? String(bankRow.bank_account_name) : null,
      account_number: maskBankAccountNumber(bankRow?.bank_account_number as string | undefined),
      ifsc: bankRow?.bank_ifsc ? String(bankRow.bank_ifsc) : null,
    },
    payment_details: isPaid
      ? {
          payment_mode: payout.payment_mode ? String(payout.payment_mode) : null,
          payment_reference: payout.reference ? String(payout.reference) : null,
          payout_date: toDateStr(payout.payout_date ?? payout.paid_at),
        }
      : null,
    itemized_commissions: allocRows.map((r: Record<string, unknown>) => ({
      commission_id: r.partner_commission_id ? Number(r.partner_commission_id) : null,
      true_up_id: r.quarterly_true_up_id ? Number(r.quarterly_true_up_id) : null,
      source_type: String(r.source_type),
      booking_code: r.booking_code ? String(r.booking_code) : 'Quarterly True-Up',
      project_name: r.project_name ? String(r.project_name) : '—',
      agreement_value: num(r.agreement_value),
      commission_amount: num(r.allocated_amount),
    })),
    clawback_details: clawbackRows.map((c: Record<string, unknown>) => ({
      id: Number(c.id),
      booking_code: c.booking_code ? String(c.booking_code) : null,
      amount: num(c.allocated_amount),
      reason: String(c.reason ?? 'Clawback deduction'),
    })),
    notes: payout.notes ? String(payout.notes) : null,
    cancellation_reason: payout.cancellation_reason ? String(payout.cancellation_reason) : null,
    downloads: {
      receipt_url: `/api/v1/partner/payouts/${Number(payout.id)}/receipt`,
      statement_url: `/api/v1/partner/payouts/${Number(payout.id)}/statement`,
    },
    actions_available: {
      can_cancel: status === 'pending',
      can_download_receipt: isPaid,
      can_download_statement: isPaid,
      can_edit: false,
    },
  };
}

export async function cancelPartnerPayout(
  scope: PartnerScope,
  payoutId: number,
  actorUserId: number,
  reason?: string,
) {
  const payout = await fetchOwnedPayoutOrThrow(scope, payoutId);
  if (String(payout.status) !== 'pending') {
    throw new ConflictError(
      'Payout is already approved and cannot be cancelled. Contact Accountant for assistance.',
      'cannot_cancel',
    );
  }

  await cancelPartnerPayoutTransactional(payoutId, reason ?? '', actorUserId);

  const summary = await getPartnerPayoutSummary(scope);

  return {
    id: payoutId,
    status: 'cancelled',
    message: 'Payout request cancelled. Your commission is available for a new request.',
    available_for_payout: summary.available_for_payout,
  };
}

function escapePdfText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function buildSimplePdfBuffer(title: string, lines: string[]): Buffer {
  const textOps = [
    'BT',
    '/F1 14 Tf',
    '50 760 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 10 Tf',
    '0 -24 Td',
  ];

  for (const line of lines.slice(0, 42)) {
    textOps.push(`(${escapePdfText(line)}) Tj`);
    textOps.push('0 -15 Td');
  }
  textOps.push('ET');

  const streamContent = textOps.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

export async function generatePartnerPayoutPdf(
  scope: PartnerScope,
  payoutId: number,
  actorUserId: number,
  kind: 'receipt' | 'statement',
): Promise<{ filename: string; buffer: Buffer }> {
  const detail = await getPartnerPayoutDetail(scope, payoutId);
  if (detail.status !== 'paid') {
    throw new ValidationError('Receipt and statement downloads are only available for paid payouts.');
  }

  await db('audit_logs').insert({
    user_type: 'user',
    user_id: actorUserId,
    entity_type: 'partner_payout',
    entity_id: payoutId,
    action: kind === 'receipt' ? 'receipt_download' : 'statement_download',
    old_value: null,
    new_value: JSON.stringify({ payout_code: detail.payout_code }),
  });

  const codeSuffix = detail.payout_code.replace(/^PAYOUT-/, '');
  const filename =
    kind === 'receipt'
      ? `PAYOUT-RECEIPT-${codeSuffix}.pdf`
      : `PAYOUT-STATEMENT-${codeSuffix}.pdf`;

  const lines = [
    `Partner: ${scope.name} (${scope.partner_code})`,
    `Payout Code: ${detail.payout_code}`,
    `Status: ${detail.status_display}`,
    `Paid Date: ${detail.payment_details?.payout_date ?? '—'}`,
    `Payment Mode: ${detail.payment_details?.payment_mode ?? '—'}`,
    `Payment Reference: ${detail.payment_details?.payment_reference ?? '—'}`,
    '------------------------------------------------------------',
    `Total Payable: INR ${detail.total_payable.toLocaleString('en-IN')}`,
    `Clawback Deduction: -INR ${detail.clawback_deduction.toLocaleString('en-IN')}`,
    `TDS Deduction (${detail.tds_rate_percent}%): -INR ${detail.tds_deduction.toLocaleString('en-IN')}`,
    `Net Paid: INR ${detail.net_amount.toLocaleString('en-IN')}`,
    '------------------------------------------------------------',
    `Bank: ${detail.bank_details.bank_name ?? '—'} | Account: ${detail.bank_details.account_number} | IFSC: ${detail.bank_details.ifsc ?? '—'}`,
    '------------------------------------------------------------',
    'Itemized Commissions:',
    ...detail.itemized_commissions.map(
      (item, idx) =>
        `${idx + 1}. ${item.booking_code} (${item.project_name}) - INR ${item.commission_amount.toLocaleString('en-IN')}`,
    ),
  ];

  const title =
    kind === 'receipt'
      ? `EDNO REALTY - PAYOUT RECEIPT (${detail.payout_code})`
      : `EDNO REALTY - ITEMIZED PAYOUT STATEMENT (${detail.payout_code})`;

  return {
    filename,
    buffer: buildSimplePdfBuffer(title, lines),
  };
}

export function getPartnerPayoutFilters() {
  return {
    statuses: Object.entries(PARTNER_PAYOUT_STATUS_LABELS).map(([value, label]) => ({
      value,
      label,
    })),
  };
}
