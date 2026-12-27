import { z } from 'zod';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  buildBuilderReceiptJournal,
  buildBuilderReversalJournal,
  type TransactionReferenceType,
} from '@real-estate/shared';
import { db, withTransaction } from '../../core/database/index.js';
import { ConflictError, NotFoundError } from '../../core/errors/index.js';
import { authenticate, requireRoles } from '../../middleware/auth.middleware.js';
import { sendCreated, sendSuccess } from '../../utils/response.js';
import { parseOrThrow } from '../../utils/validate.js';
import {
  approvePartnerPayoutTransactional,
  cancelPartnerPayoutTransactional,
  markPartnerPayoutPaidTransactional,
  postBalancedTransaction,
  requestPartnerPayoutTransactional,
  reversePostedTransactionTransactional,
} from '../accounting/accounting.service.js';

const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

const requestPayoutSchema = z.object({
  partner_id: z.coerce.number().int().positive(),
  notes: z.string().trim().max(1000).optional().default(''),
  selected_commission_ids: z.array(z.coerce.number().int().positive()).optional(),
  selected_true_up_ids: z.array(z.coerce.number().int().positive()).optional(),
  idempotency_key: z.string().trim().max(160).optional(),
});

const markPaidSchema = z.object({
  payment_mode: z.enum(['NEFT', 'RTGS', 'UPI', 'Cheque']),
  payment_reference: z.string().trim().min(2).max(120),
  payout_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(1000).optional().default(''),
  idempotency_key: z.string().trim().max(160).optional(),
});

const cancelSchema = z.object({ reason: z.string().trim().min(3).max(1000) });
const reverseSchema = z.object({ reason: z.string().trim().min(3).max(1000) });

const manualTxnSchema = z.object({
  description: z.string().trim().min(3).max(500),
  debit_account_code: z.string().trim().min(2).max(20),
  credit_account_code: z.string().trim().min(2).max(20),
  amount: z.coerce.number().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const createAccountSchema = z.object({
  account_code: z.string().trim().min(2).max(20),
  account_name: z.string().trim().min(2).max(200),
  account_type: z.enum(['asset', 'liability', 'equity', 'income', 'expense']),
  account_subtype: z.string().trim().min(2).max(50),
});

const receiveBuilderSchema = z.object({
  received_amount: z.coerce.number().positive(),
  tds_deducted: z.coerce.number().nonnegative().default(0),
  received_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payment_reference: z.string().trim().min(2).max(120),
});

const manualInvoiceSchema = z.object({
  invoice_number: z.string().trim().min(2).max(80),
  notes: z.string().trim().max(1000).optional().default(''),
});

const financeSettingsSchema = z.object({
  min_payout_threshold: z.coerce.number().nonnegative(),
  partner_tds_percent: z.coerce.number().min(0).max(100),
  builder_tds_percent: z.coerce.number().min(0).max(100),
  true_up_window_days: z.coerce.number().int().min(0).max(30),
  timezone: z.string().trim().min(2).max(60).default('Asia/Kolkata'),
});

function getActorId(request: FastifyRequest): number {
  return request.authUser ? Number(request.authUser.sub) || 1 : 1;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return value ? String(value) : new Date().toISOString();
}

function toDateStr(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? '').slice(0, 10);
}

const DEFAULT_FINANCE_SETTINGS = {
  min_payout_threshold: 5000,
  partner_tds_percent: 5,
  builder_tds_percent: 5,
  true_up_window_days: 5,
  timezone: 'Asia/Kolkata',
};

async function fetchFinanceSettings() {
  const row = await db('settings').where({ key: 'finance_module_settings' }).first();
  if (row?.value && typeof row.value === 'object') {
    return { ...DEFAULT_FINANCE_SETTINGS, ...(row.value as Record<string, unknown>) };
  }
  return DEFAULT_FINANCE_SETTINGS;
}

async function fetchFinanceState() {
  const [
    coaRows,
    txnRows,
    entryRows,
    pcRows,
    tuRows,
    bcRows,
    payoutRows,
    allocRows,
    cbAllocRows,
    cbRows,
    settings,
  ] = await Promise.all([
    db('chart_of_accounts').orderBy('account_code', 'asc'),
    db('transactions').orderBy('created_at', 'desc').limit(200),
    db('ledger_entries as le')
      .join('chart_of_accounts as coa', 'coa.id', 'le.account_id')
      .select('le.*', 'coa.account_code')
      .orderBy('le.created_at', 'desc')
      .limit(1000),
    db('partner_commissions as pc')
      .join('partners as p', 'p.id', 'pc.partner_id')
      .leftJoin('bookings as bk', 'bk.id', 'pc.booking_id')
      .leftJoin('projects as pr', 'pr.id', 'bk.project_id')
      .select('pc.*', 'p.name as partner_name', 'bk.booking_code', 'pr.name as project_name')
      .orderBy('pc.created_at', 'desc')
      .limit(200),
    db('quarterly_true_ups as tu')
      .join('partners as p', 'p.id', 'tu.partner_id')
      .select('tu.*', 'p.name as partner_name')
      .orderBy('tu.created_at', 'desc')
      .limit(200),
    db('builder_commissions as bc')
      .join('builders as b', 'b.id', 'bc.builder_id')
      .join('projects as pr', 'pr.id', 'bc.project_id')
      .join('bookings as bk', 'bk.id', 'bc.booking_id')
      .select('bc.*', 'b.name as builder_name', 'pr.name as project_name', 'bk.booking_code')
      .orderBy('bc.created_at', 'desc')
      .limit(200),
    db('partner_payouts as pp')
      .join('partners as p', 'p.id', 'pp.partner_id')
      .leftJoin('users as au', 'au.id', 'pp.approved_by')
      .leftJoin('users as pu', 'pu.id', 'pp.paid_by')
      .select(
        'pp.*',
        'p.name as partner_name',
        db.raw("NULLIF(TRIM(COALESCE(au.first_name, '') || ' ' || COALESCE(au.last_name, '')), '') AS approved_by_name"),
        db.raw("NULLIF(TRIM(COALESCE(pu.first_name, '') || ' ' || COALESCE(pu.last_name, '')), '') AS paid_by_name"),
      )
      .orderBy('pp.created_at', 'desc')
      .limit(200),
    db('partner_payout_allocations').orderBy('id', 'desc').limit(500),
    db('partner_payout_clawback_allocations').orderBy('id', 'desc').limit(500),
    db('commission_clawbacks as cb')
      .join('partners as p', 'p.id', 'cb.partner_id')
      .join('bookings as bk', 'bk.id', 'cb.booking_id')
      .select('cb.*', 'p.name as partner_name', 'bk.booking_code')
      .orderBy('cb.created_at', 'desc')
      .limit(200),
    fetchFinanceSettings(),
  ]);

  return {
    accounts: coaRows.map((a) => ({
      id: Number(a.id),
      account_code: String(a.account_code),
      account_name: String(a.account_name),
      account_type: String(a.account_type),
      account_subtype: String(a.account_subtype ?? ''),
      is_system: Boolean(a.is_system),
      is_active: a.is_active !== false,
      opening_balance: Number(a.opening_balance ?? 0),
      opening_balance_type: a.opening_balance_type === 'credit' ? 'credit' : 'debit',
    })),
    transactions: txnRows.map((t) => ({
      id: Number(t.id),
      transaction_code: String(t.transaction_code),
      transaction_date: toDateStr(t.transaction_date),
      description: String(t.description),
      reference_type: String(t.reference_type) as TransactionReferenceType,
      reference_id: t.reference_id ? Number(t.reference_id) : null,
      is_reversal: Boolean(t.is_reversal),
      reversal_of_transaction_id: t.reversal_of_transaction_id ? Number(t.reversal_of_transaction_id) : null,
      reversal_reason: t.reversal_reason ? String(t.reversal_reason) : null,
      status: String(t.status),
      posted_by: String(t.posted_by ?? 'Super Admin'),
      posted_at: t.posted_at ? toIso(t.posted_at) : null,
      created_by: String(t.created_by ?? 'Super Admin'),
      created_at: toIso(t.created_at),
    })),
    entries: entryRows.map((e) => ({
      id: Number(e.id),
      transaction_id: Number(e.transaction_id),
      account_code: String(e.account_code),
      party_type: e.party_type ? String(e.party_type) : null,
      party_id: e.party_id ? Number(e.party_id) : null,
      debit_amount: Number(e.debit_amount ?? 0),
      credit_amount: Number(e.credit_amount ?? 0),
      narration: String(e.narration ?? ''),
      created_at: toIso(e.created_at),
    })),
    partner_commissions: pcRows.map((c) => ({
      id: Number(c.id),
      partner_id: Number(c.partner_id),
      partner_name: String(c.partner_name),
      booking_id: c.booking_id ? Number(c.booking_id) : null,
      booking_code: String(c.booking_code ?? ''),
      project_name: String(c.project_name ?? ''),
      entry_kind: 'advance',
      base_amount: Number(c.base_amount ?? 0),
      rate_percent: Number(c.applicable_rate ?? 0),
      total_amount: Number(c.total_amount ?? 0),
      allocated_amount: Number(c.allocated_amount ?? 0),
      paid_amount: Number(c.paid_amount ?? 0),
      reversed_amount: Number(c.reversed_amount ?? 0),
      status: String(c.status),
      transaction_id: Number(c.advance_transaction_id ?? 0),
      created_at: toIso(c.created_at),
      paid_at: c.paid_at ? toIso(c.paid_at) : null,
    })),
    quarterly_true_ups: tuRows.map((t) => ({
      id: Number(t.id),
      partner_id: Number(t.partner_id),
      partner_name: String(t.partner_name),
      commission_rule_id: Number(t.commission_rule_id),
      period_year: Number(t.period_year),
      period_quarter: Number(t.period_quarter) as 1 | 2 | 3 | 4,
      period_label: `Q${t.period_quarter} ${t.period_year}`,
      quarter_start_date: toDateStr(t.quarter_start_date),
      quarter_end_date: toDateStr(t.quarter_end_date),
      grace_window_days: Number(t.grace_window_days ?? 5),
      grace_period_end_date: toDateStr(t.grace_period_end_date),
      timezone: String(t.timezone ?? 'Asia/Kolkata'),
      scheduled_run_at: toIso(t.scheduled_run_at),
      finalized_at: toIso(t.finalized_at),
      included_booking_ids: Array.isArray(t.included_booking_ids) ? t.included_booking_ids.map(Number) : [],
      excluded_booking_ids: Array.isArray(t.excluded_booking_ids) ? t.excluded_booking_ids.map(Number) : [],
      late_booking_ids: Array.isArray(t.late_booking_ids) ? t.late_booking_ids.map(Number) : [],
      base_true_up_delta: Number(t.base_commission_due ?? 0) - Number(t.advances_paid ?? 0),
      slab_bonus_amount: Number(t.flat_bonus_due ?? 0) + Number(t.extra_rate_bonus_due ?? 0),
      campaign_bonus_amount: Number(t.campaign_bonuses_due ?? 0),
      delta_amount: Number(t.delta_amount ?? 0),
      allocated_amount: Number(t.allocated_amount ?? 0),
      paid_amount: Number(t.paid_amount ?? 0),
      status: String(t.status),
      transaction_id: t.transaction_id ? Number(t.transaction_id) : null,
      run_idempotency_key: String(t.run_idempotency_key ?? ''),
      paid_at: t.paid_at ? toIso(t.paid_at) : null,
    })),
    builder_commissions: bcRows.map((b) => ({
      id: Number(b.id),
      builder_id: Number(b.builder_id),
      builder_name: String(b.builder_name),
      project_name: String(b.project_name),
      booking_id: Number(b.booking_id),
      booking_code: String(b.booking_code),
      base_amount_snapshot: Number(b.base_amount_snapshot ?? 0),
      builder_commission_percent: Number(b.builder_commission_percent ?? 0),
      expected_amount: Number(b.expected_amount ?? 0),
      received_amount: Number(b.received_amount ?? 0),
      tds_deducted: Number(b.tds_deducted ?? 0),
      received_date: b.received_date ? toDateStr(b.received_date) : null,
      payment_reference: b.payment_reference ? String(b.payment_reference) : null,
      status: String(b.status),
      receivable_transaction_id: Number(b.receivable_transaction_id ?? 0),
      receipt_transaction_id: b.receipt_transaction_id ? Number(b.receipt_transaction_id) : null,
      reversal_transaction_id: b.reversal_transaction_id ? Number(b.reversal_transaction_id) : null,
    })),
    payouts: payoutRows.map((p) => ({
      id: Number(p.id),
      payout_code: String(p.payout_code),
      partner_id: Number(p.partner_id),
      partner_name: String(p.partner_name),
      total_payable: Number(p.total_amount ?? 0),
      clawback_deduction: Number(p.clawback_deduction ?? 0),
      tds_deduction: Number(p.tds_deduction ?? 0),
      net_amount: Number(p.net_amount ?? 0),
      payment_mode: p.payment_mode ? String(p.payment_mode) : null,
      payment_reference: p.reference ? String(p.reference) : null,
      payout_date: p.payout_date ? toDateStr(p.payout_date) : null,
      status: String(p.status),
      transaction_id: p.transaction_id ? Number(p.transaction_id) : null,
      idempotency_key: p.idempotency_key ? String(p.idempotency_key) : null,
      mark_paid_idempotency_key: p.mark_paid_idempotency_key ? String(p.mark_paid_idempotency_key) : null,
      requested_at: toIso(p.requested_at ?? p.created_at),
      approved_by: p.approved_by_name ? String(p.approved_by_name) : null,
      approved_at: p.approved_at ? toIso(p.approved_at) : null,
      paid_by: p.paid_by_name ? String(p.paid_by_name) : null,
      paid_at: p.paid_at ? toIso(p.paid_at) : null,
      cancellation_reason: p.cancellation_reason ? String(p.cancellation_reason) : null,
      notes: String(p.notes ?? ''),
    })),
    payout_allocations: allocRows.map((a) => ({
      id: Number(a.id),
      payout_id: Number(a.payout_id),
      source_type: String(a.source_type),
      partner_commission_id: a.partner_commission_id ? Number(a.partner_commission_id) : null,
      quarterly_true_up_id: a.quarterly_true_up_id ? Number(a.quarterly_true_up_id) : null,
      label: a.partner_commission_id ? `Commission #${a.partner_commission_id}` : `True-Up #${a.quarterly_true_up_id}`,
      allocated_amount: Number(a.allocated_amount ?? 0),
      status: String(a.status),
    })),
    payout_clawback_allocations: cbAllocRows.map((a) => ({
      id: Number(a.id),
      payout_id: Number(a.payout_id),
      clawback_id: Number(a.clawback_id),
      applied_amount: Number(a.applied_amount ?? 0),
      status: String(a.status),
    })),
    clawbacks: cbRows.map((c) => ({
      id: Number(c.id),
      partner_id: Number(c.partner_id),
      partner_name: String(c.partner_name),
      booking_id: Number(c.booking_id),
      booking_code: String(c.booking_code),
      partner_commission_id: c.partner_commission_id ? Number(c.partner_commission_id) : null,
      clawback_amount: Number(c.clawback_amount ?? c.amount ?? 0),
      recovered_amount: Number(c.recovered_amount ?? 0),
      outstanding_amount: Number(c.outstanding_amount ?? 0),
      refund_ratio: Number(c.refund_ratio ?? 1),
      reason: String(c.reason),
      already_paid: Boolean(c.transaction_id),
      beyond_window_manual: c.status === 'manual_invoice',
      status: String(c.status),
      transaction_id: Number(c.transaction_id ?? 0),
      idempotency_key: c.idempotency_key ? String(c.idempotency_key) : null,
      applied_to_payout_id: c.applied_to_payout_id ? Number(c.applied_to_payout_id) : null,
      manual_invoice_number: c.manual_invoice_number ? String(c.manual_invoice_number) : null,
      manual_notes: String(c.manual_notes ?? ''),
      created_at: toIso(c.created_at),
    })),
    settings,
  };
}

export async function financeRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = [authenticate, requireRoles('super_admin', 'accountant')];

  app.get('/state', { preHandler }, async (_req, reply) => {
    return sendSuccess(reply, await fetchFinanceState(), 'Finance ledger state retrieved');
  });

  app.post('/payouts/request', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(requestPayoutSchema, request.body);
    const settings = await fetchFinanceSettings();
    const result = await requestPartnerPayoutTransactional({
      partner_id: input.partner_id,
      actor_user_id: getActorId(request),
      min_payout_threshold: Number(settings.min_payout_threshold ?? 0),
      partner_tds_percent: Number(settings.partner_tds_percent ?? 5),
      input: {
        notes: input.notes,
        selected_commission_ids: input.selected_commission_ids,
        selected_true_up_ids: input.selected_true_up_ids,
        idempotency_key: input.idempotency_key,
      },
    });
    return sendCreated(reply, { result, ...(await fetchFinanceState()) }, 'Payout requested');
  });

  app.post('/payouts/:id/approve', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    await approvePartnerPayoutTransactional(id, getActorId(request));
    return sendSuccess(reply, await fetchFinanceState(), 'Payout approved');
  });

  app.post('/payouts/:id/mark-paid', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(markPaidSchema, request.body);
    const payout = await db('partner_payouts as pp')
      .leftJoin('partners as p', 'p.id', 'pp.partner_id')
      .where('pp.id', id)
      .select('p.name as partner_name')
      .first();
    const result = await markPartnerPayoutPaidTransactional({
      payout_id: id,
      partner_name: String(payout?.partner_name ?? 'Partner'),
      actor_user_id: getActorId(request),
      input: {
        payment_mode: input.payment_mode,
        payment_reference: input.payment_reference,
        payout_date: input.payout_date,
        notes: input.notes,
        idempotency_key: input.idempotency_key,
      },
    });
    return sendSuccess(reply, { result, ...(await fetchFinanceState()) }, 'Payout marked paid');
  });

  app.post('/payouts/:id/cancel', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(cancelSchema, request.body);
    await cancelPartnerPayoutTransactional(id, reason, getActorId(request));
    return sendSuccess(reply, await fetchFinanceState(), 'Payout cancelled');
  });

  app.post('/transactions/:id/reverse', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(reverseSchema, request.body);
    const result = await reversePostedTransactionTransactional({
      transaction_id: id,
      reason,
      entry_date: new Date().toISOString().slice(0, 10),
      actor_user_id: getActorId(request),
    });
    return sendSuccess(reply, { result, ...(await fetchFinanceState()) }, 'Transaction reversed');
  });

  app.post('/transactions/manual', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(manualTxnSchema, request.body);
    const actorId = getActorId(request);
    const posted = await withTransaction((trx) =>
      postBalancedTransaction(trx, {
        transaction_date: input.date,
        description: input.description,
        reference_type: 'adjustment',
        reference_id: null,
        actor_user_id: actorId,
        lines: [
          {
            account_code: input.debit_account_code,
            party_type: 'company',
            party_id: null,
            debit_amount: input.amount,
            credit_amount: 0,
            narration: input.description,
          },
          {
            account_code: input.credit_account_code,
            party_type: 'company',
            party_id: null,
            debit_amount: 0,
            credit_amount: input.amount,
            narration: input.description,
          },
        ],
      }),
    );
    return sendCreated(reply, { posted, ...(await fetchFinanceState()) }, 'Manual journal posted');
  });

  app.post('/accounts', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(createAccountSchema, request.body);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const exists = await trx('chart_of_accounts').where({ account_code: input.account_code }).first();
      if (exists) throw new ConflictError(`Account code ${input.account_code} already exists`);
      const [inserted] = await trx('chart_of_accounts')
        .insert({
          account_code: input.account_code,
          account_name: input.account_name,
          account_type: input.account_type,
          account_subtype: input.account_subtype,
          is_system: false,
          is_active: true,
        })
        .returning<{ id: number }[]>('id');
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'chart_of_account',
        entity_id: Number(inserted?.id),
        action: 'create',
        old_value: null,
        new_value: JSON.stringify(input),
      });
    });
    return sendCreated(reply, await fetchFinanceState(), 'Account created');
  });

  app.post('/builder-commissions/:id/receive', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(receiveBuilderSchema, request.body);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const bc = await trx('builder_commissions as bc')
        .join('builders as b', 'b.id', 'bc.builder_id')
        .join('bookings as bk', 'bk.id', 'bc.booking_id')
        .where('bc.id', id)
        .select('bc.*', 'b.name as builder_name', 'bk.booking_code')
        .first();
      if (!bc) throw new NotFoundError('Builder commission not found');
      const lines = buildBuilderReceiptJournal({
        builder_id: Number(bc.builder_id),
        builder_name: String(bc.builder_name),
        booking_code: String(bc.booking_code),
        gross_settled: input.received_amount + input.tds_deducted,
        tds_deducted: input.tds_deducted,
      });
      const txn = await postBalancedTransaction(trx, {
        transaction_date: input.received_date,
        description: `Builder commission received: ${bc.booking_code}`,
        reference_type: 'builder_commission',
        reference_id: id,
        actor_user_id: actorId,
        lines,
      });
      const nextReceived = Number(bc.received_amount ?? 0) + input.received_amount;
      const nextStatus = nextReceived + input.tds_deducted >= Number(bc.expected_amount ?? 0) ? 'received' : 'partial';
      await trx('builder_commissions').where({ id }).update({
        received_amount: nextReceived,
        tds_deducted: Number(bc.tds_deducted ?? 0) + input.tds_deducted,
        received_date: input.received_date,
        payment_reference: input.payment_reference,
        receipt_transaction_id: txn.id,
        status: nextStatus,
        updated_at: trx.fn.now(),
      });
    });
    return sendSuccess(reply, await fetchFinanceState(), 'Builder commission received');
  });

  app.post('/builder-commissions/:id/reverse', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(reverseSchema, request.body);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const bc = await trx('builder_commissions as bc')
        .join('builders as b', 'b.id', 'bc.builder_id')
        .join('bookings as bk', 'bk.id', 'bc.booking_id')
        .where('bc.id', id)
        .select('bc.*', 'b.name as builder_name', 'bk.booking_code')
        .first();
      if (!bc) throw new NotFoundError('Builder commission not found');
      const cashReceived = Number(bc.received_amount ?? 0) > 0;
      const lines = buildBuilderReversalJournal({
        builder_id: Number(bc.builder_id),
        builder_name: String(bc.builder_name),
        booking_code: String(bc.booking_code),
        amount: cashReceived ? Number(bc.received_amount) : Number(bc.expected_amount ?? 0),
        cash_already_received: cashReceived,
      });
      const txn = await postBalancedTransaction(trx, {
        transaction_date: new Date().toISOString().slice(0, 10),
        description: `Builder commission reversed: ${bc.booking_code} (${reason})`,
        reference_type: 'reversal',
        reference_id: id,
        actor_user_id: actorId,
        lines,
      });
      await trx('builder_commissions').where({ id }).update({
        status: 'reversed',
        reversal_transaction_id: txn.id,
        updated_at: trx.fn.now(),
      });
    });
    return sendSuccess(reply, await fetchFinanceState(), 'Builder commission reversed');
  });

  app.post('/clawbacks/:id/manual-invoice', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const input = parseOrThrow(manualInvoiceSchema, request.body);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const cb = await trx('commission_clawbacks').where({ id }).first();
      if (!cb) throw new NotFoundError('Clawback not found');
      await trx('commission_clawbacks').where({ id }).update({
        status: 'manual_invoice',
        manual_invoice_number: input.invoice_number,
        manual_notes: input.notes,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'commission_clawback',
        entity_id: id,
        action: 'update',
        old_value: JSON.stringify({ status: cb.status }),
        new_value: JSON.stringify({ status: 'manual_invoice', ...input }),
      });
    });
    return sendSuccess(reply, await fetchFinanceState(), 'Manual recovery invoice logged');
  });

  app.get('/clawbacks', { preHandler }, async (_request: FastifyRequest, reply: FastifyReply) => {
    const rows = await db('commission_clawbacks as cb')
      .leftJoin('partners as p', 'p.id', 'cb.partner_id')
      .leftJoin('bookings as bk', 'bk.id', 'cb.booking_id')
      .orderBy('cb.created_at', 'desc')
      .select(
        'cb.id',
        'cb.partner_commission_id',
        'cb.partner_id',
        'cb.booking_id',
        'cb.amount',
        'cb.clawback_amount',
        'cb.recovered_amount',
        'cb.outstanding_amount',
        'cb.reason',
        'cb.status',
        'cb.applied_to_payout_id',
        'cb.manual_invoice_number',
        'cb.manual_notes',
        'cb.applied_at',
        'cb.created_at',
        'p.name as partner_name',
        'bk.booking_code',
      );
    const items = rows.map((r) => ({
      id: Number(r.id),
      partner_commission_id: Number(r.partner_commission_id),
      partner_id: Number(r.partner_id),
      partner_name: String(r.partner_name ?? ''),
      booking_id: Number(r.booking_id),
      booking_code: String(r.booking_code ?? ''),
      clawback_amount: Number(r.clawback_amount ?? r.amount ?? 0),
      recovered_amount: Number(r.recovered_amount ?? 0),
      outstanding_amount: Number(r.outstanding_amount ?? r.amount ?? 0),
      reason: String(r.reason ?? ''),
      status: String(r.status),
      applied_to_payout_id: r.applied_to_payout_id ? Number(r.applied_to_payout_id) : null,
      manual_invoice_number: r.manual_invoice_number ? String(r.manual_invoice_number) : null,
      manual_notes: r.manual_notes ? String(r.manual_notes) : null,
      applied_at: r.applied_at ? String(r.applied_at) : null,
      created_at: r.created_at ? String(r.created_at) : null,
    }));
    const kpis = {
      total_count: items.length,
      pending_count: items.filter((i) => i.status === 'pending').length,
      recovered_total: items.reduce((s, i) => s + i.recovered_amount, 0),
      outstanding_total: items.reduce((s, i) => s + i.outstanding_amount, 0),
    };
    return sendSuccess(reply, { data: items, kpis }, 'Clawbacks retrieved');
  });

  app.post('/clawbacks/:id/verify', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const cb = await trx('commission_clawbacks').where({ id }).first();
      if (!cb) throw new NotFoundError('Clawback not found');
      const note = `${cb.manual_notes ? `${String(cb.manual_notes)} | ` : ''}Verified by user #${actorId} on ${new Date().toISOString().slice(0, 10)}`;
      await trx('commission_clawbacks').where({ id }).update({
        manual_notes: note,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'commission_clawback',
        entity_id: id,
        action: 'verify',
        old_value: JSON.stringify({ status: cb.status }),
        new_value: JSON.stringify({ verified: true, verified_by: actorId }),
      });
    });
    return sendSuccess(reply, await fetchFinanceState(), 'Clawback verified');
  });

  app.post('/clawbacks/:id/recover', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const cb = await trx('commission_clawbacks').where({ id }).first();
      if (!cb) throw new NotFoundError('Clawback not found');
      const totalAmt = Number(cb.clawback_amount ?? cb.amount ?? 0);
      await trx('commission_clawbacks').where({ id }).update({
        status: 'resolved',
        recovered_amount: totalAmt,
        outstanding_amount: 0,
        applied_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'commission_clawback',
        entity_id: id,
        action: 'recover',
        old_value: JSON.stringify({ status: cb.status, outstanding_amount: cb.outstanding_amount }),
        new_value: JSON.stringify({ status: 'resolved', recovered_amount: totalAmt, outstanding_amount: 0 }),
      });
    });
    return sendSuccess(reply, await fetchFinanceState(), 'Clawback marked as recovered');
  });

  app.post('/clawbacks/:id/waive', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = parseOrThrow(idParamSchema, request.params);
    const { reason } = parseOrThrow(z.object({ reason: z.string().trim().min(10).max(500) }), request.body);
    const actorId = getActorId(request);
    await withTransaction(async (trx) => {
      const cb = await trx('commission_clawbacks').where({ id }).first();
      if (!cb) throw new NotFoundError('Clawback not found');
      const note = `${cb.manual_notes ? `${String(cb.manual_notes)} | ` : ''}Waived: ${reason}`;
      await trx('commission_clawbacks').where({ id }).update({
        status: 'resolved',
        outstanding_amount: 0,
        manual_notes: note,
        updated_at: trx.fn.now(),
      });
      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: actorId,
        entity_type: 'commission_clawback',
        entity_id: id,
        action: 'waive',
        old_value: JSON.stringify({ status: cb.status, outstanding_amount: cb.outstanding_amount }),
        new_value: JSON.stringify({ status: 'resolved', waived: true, reason }),
      });
    });
    return sendSuccess(reply, await fetchFinanceState(), 'Clawback waived');
  });

  app.put('/settings', { preHandler }, async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseOrThrow(financeSettingsSchema, request.body);
    const actorId = getActorId(request);
    await db('settings')
      .insert({
        category: 'business',
        key: 'finance_module_settings',
        value: JSON.stringify(input),
        value_type: 'string',
        is_encrypted: false,
        is_critical: false,
        updated_by: actorId,
      })
      .onConflict('key')
      .merge({
        value: JSON.stringify(input),
        updated_by: actorId,
        updated_at: db.fn.now(),
      });
    return sendSuccess(reply, await fetchFinanceState(), 'Finance settings saved');
  });
}
