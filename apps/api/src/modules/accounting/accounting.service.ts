import type { Knex } from 'knex';
import {
  ACCOUNT_CODES,
  allocateClawbacksForPayout,
  assertBalancedJournal,
  buildClawbackJournal,
  buildPartnerPayoutJournal,
  buildQuarterlyTrueUpJournal,
  buildReversalJournal,
  calculateCommissionForPeriod,
  calculatePayoutBreakdown,
  calculateProportionalClawback,
  calculateQuarterlyTrueUp,
  canRunQuarterlyTrueUp,
  classifyBookingForQuarter,
  getQuarterSchedule,
  roundCurrency,
  type CampaignBonusRuleInput,
  type CommissionRuleCore,
  type EligibleBookingSnapshot,
  type JournalLineInput,
  type PartnerCategoryScope,
  type TransactionReferenceType,
} from '@real-estate/shared';
import {
  markPayoutPaidSchema,
  requestPartnerPayoutSchema,
  reverseTransactionSchema,
  runQuarterlyTrueUpSchema,
  triggerClawbackSchema,
  type MarkPayoutPaidInput,
  type RequestPartnerPayoutInput,
  type TriggerClawbackInput,
} from '@real-estate/validation';
import { withTransaction } from '../../core/database/index.js';
import { ConflictError, NotFoundError, ValidationError } from '../../core/errors/index.js';

interface DbTransactionRow {
  id: number;
  transaction_code: string;
  transaction_date: string;
  description: string;
  reference_type: TransactionReferenceType;
  reference_id: number | null;
  is_reversal: boolean;
  reversal_of_transaction_id: number | null;
  reversal_reason: string | null;
  status: 'draft' | 'posted' | 'voided';
  idempotency_key: string | null;
  created_by: number | null;
}

interface DbCoaRow {
  id: number;
  account_code: string;
}

interface DbLedgerEntryRow {
  id: number;
  transaction_id: number;
  account_id: number;
  party_type: 'builder' | 'partner' | 'company' | null;
  party_id: number | null;
  debit_amount: string | number;
  credit_amount: string | number;
  narration: string | null;
}

interface DbPartnerCommissionRow {
  id: number;
  partner_id: number;
  booking_id: number | null;
  total_amount: string | number;
  allocated_amount: string | number;
  paid_amount: string | number;
  reversed_amount: string | number;
  status: string;
}

interface DbQuarterlyTrueUpRow {
  id: number;
  partner_id: number;
  commission_rule_id: number;
  period_year: number;
  period_quarter: 1 | 2 | 3 | 4;
  quarter_start_date: string | null;
  quarter_end_date: string | null;
  grace_window_days: number;
  grace_period_end_date: string | null;
  timezone: string;
  scheduled_run_at: string | null;
  finalized_at: string | null;
  total_units: number;
  aggregate_base: string | number;
  slab_unlocked: string | Record<string, unknown>;
  base_commission_due: string | number;
  flat_bonus_due: string | number;
  extra_rate_bonus_due: string | number;
  campaign_bonuses_due: string | number;
  total_commission_due: string | number;
  advances_paid: string | number;
  delta_amount: string | number;
  allocated_amount: string | number;
  paid_amount: string | number;
  included_booking_ids: string | number[] | null;
  excluded_booking_ids: string | number[] | null;
  late_booking_ids: string | number[] | null;
  status: string;
  transaction_id: number | null;
  run_idempotency_key: string | null;
}

interface DbClawbackRow {
  id: number;
  partner_id: number;
  booking_id: number;
  partner_commission_id: number | null;
  clawback_amount: string | number;
  recovered_amount: string | number;
  outstanding_amount: string | number;
  refund_ratio: string | number;
  reason: string;
  status: string;
  transaction_id: number | null;
  idempotency_key: string | null;
  manual_notes: string | null;
  created_by: number | null;
  created_at: string;
}

interface DbPayoutRow {
  id: number;
  payout_code: string;
  partner_id: number;
  total_payable: string | number;
  clawback_deduction: string | number;
  tds_deduction: string | number;
  net_amount: string | number;
  status: string;
  transaction_id: number | null;
  idempotency_key: string | null;
  mark_paid_idempotency_key: string | null;
  requested_by: number | null;
  requested_at: string | null;
  notes: string | null;
}

interface DbPayoutAllocationRow {
  id: number;
  payout_id: number;
  source_type: 'partner_commission' | 'quarterly_true_up';
  partner_commission_id: number | null;
  quarterly_true_up_id: number | null;
  allocated_amount: string | number;
  status: 'reserved' | 'paid' | 'released';
}

interface DbPayoutClawbackAllocationRow {
  id: number;
  payout_id: number;
  clawback_id: number;
  applied_amount: string | number;
  status: 'reserved' | 'applied' | 'released';
}

/**
 * Posts a balanced double-entry transaction using the strict PostgreSQL lifecycle:
 *   1. INSERT header with status = 'draft'
 *   2. INSERT >= 2 validated ledger lines
 *   3. UPDATE header draft -> posted (DB trigger checks >= 2 lines, Dr = Cr > 0, locks rows)
 *   4. Write audit_logs record in the same transaction
 */
export async function postBalancedTransaction(
  trx: Knex.Transaction,
  params: {
    transaction_date: string;
    description: string;
    reference_type: TransactionReferenceType;
    reference_id: number | null;
    lines: readonly JournalLineInput[];
    actor_user_id: number;
    idempotency_key?: string | null;
    is_reversal?: boolean;
    reversal_of_transaction_id?: number | null;
    reversal_reason?: string | null;
    audit_action?: 'create' | 'reverse' | 'adjustment';
  },
): Promise<{ id: number; transaction_code: string; reused: boolean }> {
  if (params.idempotency_key) {
    const existing = await trx<DbTransactionRow>('transactions')
      .where({ idempotency_key: params.idempotency_key })
      .first();
    if (existing) {
      return {
        id: Number(existing.id),
        transaction_code: existing.transaction_code,
        reused: true,
      };
    }
  }

  assertBalancedJournal(params.lines);

  const accountCodes = [...new Set(params.lines.map((l) => l.account_code))];
  const coaRows = await trx<DbCoaRow>('chart_of_accounts').whereIn('account_code', accountCodes);
  const codeToId = new Map(coaRows.map((c) => [c.account_code, Number(c.id)]));
  for (const code of accountCodes) {
    if (!codeToId.has(code)) {
      throw new ValidationError(`Chart of Account code '${code}' does not exist.`);
    }
  }

  const maxRow = await trx('transactions').max<{ max_id: string | null }>('id as max_id').first();
  const nextNum = (maxRow?.max_id ? Number(maxRow.max_id) : 0) + 1;
  const year = params.transaction_date.slice(0, 4) || String(new Date().getUTCFullYear());
  const transactionCode = `TXN-${year}-${String(nextNum).padStart(5, '0')}`;

  // Step 1: Insert header strictly as 'draft'
  const [draftTxn] = await trx<DbTransactionRow>('transactions')
    .insert({
      transaction_code: transactionCode,
      transaction_date: params.transaction_date,
      description: params.description,
      reference_type: params.reference_type,
      reference_id: params.reference_id,
      is_reversal: params.is_reversal ?? false,
      reversal_of_transaction_id: params.reversal_of_transaction_id ?? null,
      reversal_reason: params.reversal_reason ?? null,
      status: 'draft',
      idempotency_key: params.idempotency_key ?? null,
      created_by: params.actor_user_id,
    })
    .returning(['id', 'transaction_code']);

  const txnId = Number(draftTxn!.id);

  // Step 2: Insert 2+ ledger lines against draft header
  await trx('ledger_entries').insert(
    params.lines.map((line) => ({
      transaction_id: txnId,
      account_id: codeToId.get(line.account_code)!,
      party_type: line.party_type,
      party_id: line.party_id,
      debit_amount: roundCurrency(line.debit_amount),
      credit_amount: roundCurrency(line.credit_amount),
      narration: line.narration,
    })),
  );

  // Step 3: Transition draft -> posted (enforced by DB posting gate trigger)
  await trx('transactions')
    .where({ id: txnId, status: 'draft' })
    .update({
      status: 'posted',
      posted_by: params.actor_user_id,
      posted_at: trx.fn.now(),
      updated_at: trx.fn.now(),
    });

  // Step 4: Audit trail
  await trx('audit_logs').insert({
    user_type: 'user',
    user_id: params.actor_user_id,
    entity_type: 'transaction',
    entity_id: txnId,
    action: params.audit_action ?? 'create',
    old_value: null,
    new_value: JSON.stringify({
      transaction_code: transactionCode,
      reference_type: params.reference_type,
      reference_id: params.reference_id,
      lines_count: params.lines.length,
    }),
  });

  return { id: txnId, transaction_code: transactionCode, reused: false };
}

/**
 * Bug 1 Fix: Requests a partner payout with EXPLICIT allocations for selected
 * (or all available) partner_commissions and quarterly_true_ups, plus FIFO
 * reservation of eligible clawbacks. Uses advisory lock + FOR UPDATE row locks.
 */
export async function requestPartnerPayoutTransactional(
  params: {
    partner_id: number;
    actor_user_id: number;
    min_payout_threshold: number;
    partner_tds_percent: number;
    input: RequestPartnerPayoutInput;
  },
  existingTrx?: Knex.Transaction,
): Promise<{
  id: number;
  payout_code: string;
  total_payable: number;
  clawback_deduction: number;
  tds_deduction: number;
  net_amount: number;
  reused: boolean;
}> {
  const parsed = requestPartnerPayoutSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid payout request payload.');
  }
  const input = parsed.data;

  return withTransaction(async (trx) => {
    await trx.raw('SELECT pg_advisory_xact_lock(713000, ?)', [params.partner_id]);

    if (input.idempotency_key) {
      const existing = await trx<DbPayoutRow>('partner_payouts')
        .where({ idempotency_key: input.idempotency_key })
        .first();
      if (existing) {
        return {
          id: Number(existing.id),
          payout_code: existing.payout_code,
          total_payable: roundCurrency(Number(existing.total_payable)),
          clawback_deduction: roundCurrency(Number(existing.clawback_deduction)),
          tds_deduction: roundCurrency(Number(existing.tds_deduction)),
          net_amount: roundCurrency(Number(existing.net_amount)),
          reused: true,
        };
      }
    }

    // Lock candidate partner commissions
    let commQuery = trx<DbPartnerCommissionRow>('partner_commissions')
      .where({ partner_id: params.partner_id, status: 'payable' })
      .forUpdate();
    if (input.selected_commission_ids !== undefined) {
      if (input.selected_commission_ids.length === 0) {
        commQuery = commQuery.whereRaw('1 = 0');
      } else {
        commQuery = commQuery.whereIn('id', input.selected_commission_ids);
      }
    }
    const commissions = await commQuery;
    if (
      input.selected_commission_ids &&
      commissions.length !== input.selected_commission_ids.length
    ) {
      throw new ConflictError(
        'One or more selected commissions are not payable or are already allocated to another payout.',
        'COMMISSION_NOT_AVAILABLE',
      );
    }

    // Lock candidate positive quarterly true-ups
    let tuQuery = trx<DbQuarterlyTrueUpRow>('quarterly_true_ups')
      .where({ partner_id: params.partner_id, status: 'calculated' })
      .andWhere('delta_amount', '>', 0)
      .forUpdate();
    if (input.selected_true_up_ids !== undefined) {
      if (input.selected_true_up_ids.length === 0) {
        tuQuery = tuQuery.whereRaw('1 = 0');
      } else {
        tuQuery = tuQuery.whereIn('id', input.selected_true_up_ids);
      }
    }
    const trueUps = await tuQuery;
    if (input.selected_true_up_ids && trueUps.length !== input.selected_true_up_ids.length) {
      throw new ConflictError(
        'One or more selected quarterly true-ups are unavailable or already allocated.',
        'TRUE_UP_NOT_AVAILABLE',
      );
    }

    // Compute exact full remaining payable balance per selected record (Q7c: no partial payout)
    const commAllocations = commissions.map((c) => {
      const remaining = roundCurrency(
        Number(c.total_amount) -
          Number(c.reversed_amount ?? 0) -
          Number(c.allocated_amount) -
          Number(c.paid_amount),
      );
      if (remaining <= 0) {
        throw new ConflictError(
          `Commission #${c.id} has no remaining payable balance.`,
          'COMMISSION_ALREADY_ALLOCATED',
        );
      }
      return { source_id: Number(c.id), amount: remaining };
    });

    const tuAllocations = trueUps.map((tu) => {
      const remaining = roundCurrency(
        Number(tu.delta_amount) - Number(tu.allocated_amount) - Number(tu.paid_amount),
      );
      if (remaining <= 0) {
        throw new ConflictError(
          `Quarterly true-up #${tu.id} has no remaining payable balance.`,
          'TRUE_UP_ALREADY_ALLOCATED',
        );
      }
      return { source_id: Number(tu.id), amount: remaining };
    });

    const totalPayable = roundCurrency(
      commAllocations.reduce((s, a) => s + a.amount, 0) +
        tuAllocations.reduce((s, a) => s + a.amount, 0),
    );
    if (totalPayable <= 0) {
      throw new ValidationError('No available payable commissions or quarterly true-ups.');
    }
    if (totalPayable < params.min_payout_threshold) {
      throw new ValidationError(
        `Minimum payout threshold is ₹${params.min_payout_threshold}. Selected payable: ₹${totalPayable}.`,
      );
    }

    // Lock open clawbacks and compute deterministic FIFO deduction
    const openClawbacks = await trx<DbClawbackRow>('commission_clawbacks')
      .where({ partner_id: params.partner_id })
      .whereIn('status', ['pending', 'partially_recovered'])
      .andWhere('outstanding_amount', '>', 0)
      .forUpdate();

    const cbPlan = allocateClawbacksForPayout({
      total_payable: totalPayable,
      open_clawbacks: openClawbacks.map((cb) => ({
        id: Number(cb.id),
        outstanding_amount: Number(cb.outstanding_amount),
        created_at: String(cb.created_at),
      })),
    });

    const breakdown = calculatePayoutBreakdown({
      total_payable: totalPayable,
      pending_clawback: cbPlan.total_deducted,
      tds_percent: params.partner_tds_percent,
    });

    const maxRow = await trx('partner_payouts').max<{ max_id: string | null }>('id as max_id').first();
    const nextNum = (maxRow?.max_id ? Number(maxRow.max_id) : 0) + 1;
    const year = new Date().getUTCFullYear();
    const payoutCode = `PAYOUT-${year}-${String(nextNum).padStart(3, '0')}`;

    const [created] = await trx<DbPayoutRow>('partner_payouts')
      .insert({
        payout_code: payoutCode,
        partner_id: params.partner_id,
        total_payable: breakdown.total_payable,
        clawback_deduction: breakdown.clawback_deduction,
        tds_deduction: breakdown.tds_deduction,
        net_amount: breakdown.net_amount,
        status: 'pending',
        idempotency_key: input.idempotency_key ?? null,
        requested_by: params.actor_user_id,
        requested_at: trx.fn.now() as unknown as string,
        notes: input.notes || null,
      })
      .returning(['id', 'payout_code']);

    const payoutId = Number(created!.id);

    // Reserve explicit commission allocations
    for (const alloc of commAllocations) {
      await trx('partner_payout_allocations').insert({
        payout_id: payoutId,
        source_type: 'partner_commission',
        partner_commission_id: alloc.source_id,
        quarterly_true_up_id: null,
        allocated_amount: alloc.amount,
        status: 'reserved',
      });
      await trx('partner_commissions')
        .where({ id: alloc.source_id })
        .update({
          allocated_amount: alloc.amount,
          status: 'reserved',
          updated_at: trx.fn.now(),
        });
    }

    // Reserve explicit quarterly true-up allocations
    for (const alloc of tuAllocations) {
      await trx('partner_payout_allocations').insert({
        payout_id: payoutId,
        source_type: 'quarterly_true_up',
        partner_commission_id: null,
        quarterly_true_up_id: alloc.source_id,
        allocated_amount: alloc.amount,
        status: 'reserved',
      });
      await trx('quarterly_true_ups')
        .where({ id: alloc.source_id })
        .update({
          allocated_amount: alloc.amount,
          status: 'reserved',
          updated_at: trx.fn.now(),
        });
    }

    // Reserve clawback recovery allocations
    for (const cbAlloc of cbPlan.allocations) {
      await trx('partner_payout_clawback_allocations').insert({
        payout_id: payoutId,
        clawback_id: cbAlloc.clawback_id,
        applied_amount: cbAlloc.applied_amount,
        status: 'reserved',
      });
    }

    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: params.actor_user_id,
      entity_type: 'partner_payout',
      entity_id: payoutId,
      action: 'request',
      old_value: null,
      new_value: JSON.stringify({
        payout_code: payoutCode,
        total_payable: breakdown.total_payable,
        clawback_deduction: breakdown.clawback_deduction,
        tds_deduction: breakdown.tds_deduction,
        net_amount: breakdown.net_amount,
        commission_ids: commAllocations.map((a) => a.source_id),
        true_up_ids: tuAllocations.map((a) => a.source_id),
        clawback_allocations: cbPlan.allocations,
      }),
    });

    return {
      id: payoutId,
      payout_code: payoutCode,
      total_payable: breakdown.total_payable,
      clawback_deduction: breakdown.clawback_deduction,
      tds_deduction: breakdown.tds_deduction,
      net_amount: breakdown.net_amount,
      reused: false,
    };
  }, existingTrx);
}

export async function approvePartnerPayoutTransactional(
  payoutId: number,
  actorUserId: number,
  existingTrx?: Knex.Transaction,
): Promise<void> {
  await withTransaction(async (trx) => {
    const payout = await trx<DbPayoutRow>('partner_payouts')
      .where({ id: payoutId })
      .forUpdate()
      .first();
    if (!payout) throw new NotFoundError('Payout not found.');
    if (payout.status !== 'pending') {
      throw new ConflictError('Only pending payouts can be approved.', 'INVALID_PAYOUT_STATE');
    }
    await trx('partner_payouts')
      .where({ id: payoutId })
      .update({
        status: 'approved',
        approved_by: actorUserId,
        approved_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });
    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: actorUserId,
      entity_type: 'partner_payout',
      entity_id: payoutId,
      action: 'approve',
      old_value: null,
      new_value: null,
    });
  }, existingTrx);
}

/**
 * Bug 1 & Bug 2 Fix: Marks an approved payout paid atomically and idempotently.
 * Updates ONLY the explicit allocated partner_commissions, quarterly_true_ups,
 * and commission_clawbacks linked to this payout — never blanket partner updates.
 */
export async function markPartnerPayoutPaidTransactional(
  params: {
    payout_id: number;
    partner_name: string;
    actor_user_id: number;
    input: MarkPayoutPaidInput;
  },
  existingTrx?: Knex.Transaction,
): Promise<{
  payout_id: number;
  transaction_id: number;
  transaction_code: string;
  reused: boolean;
}> {
  const parsed = markPayoutPaidSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid mark-paid payload.');
  }
  const input = parsed.data;

  return withTransaction(async (trx) => {
    const payout = await trx<DbPayoutRow>('partner_payouts')
      .where({ id: params.payout_id })
      .forUpdate()
      .first();
    if (!payout) throw new NotFoundError('Payout not found.');

    // Idempotent duplicate mark-paid handling
    if (payout.status === 'paid') {
      if (
        input.idempotency_key &&
        payout.mark_paid_idempotency_key === input.idempotency_key &&
        payout.transaction_id
      ) {
        const txn = await trx<DbTransactionRow>('transactions')
          .where({ id: payout.transaction_id })
          .first();
        return {
          payout_id: Number(payout.id),
          transaction_id: Number(payout.transaction_id),
          transaction_code: txn?.transaction_code ?? '',
          reused: true,
        };
      }
      throw new ConflictError('Payout has already been marked paid.', 'PAYOUT_ALREADY_PAID');
    }
    if (payout.status !== 'approved') {
      throw new ConflictError('Payout must be approved before marking paid.', 'INVALID_PAYOUT_STATE');
    }

    const allocations = await trx<DbPayoutAllocationRow>('partner_payout_allocations')
      .where({ payout_id: params.payout_id, status: 'reserved' })
      .forUpdate();
    if (allocations.length === 0) {
      throw new ConflictError('Payout has no reserved allocations to settle.', 'MISSING_ALLOCATIONS');
    }

    const allocatedSum = roundCurrency(
      allocations.reduce((s, a) => s + Number(a.allocated_amount), 0),
    );
    const totalPayable = roundCurrency(Number(payout.total_payable));
    if (allocatedSum !== totalPayable) {
      throw new ConflictError(
        `Allocated sum (₹${allocatedSum}) does not match payout total (₹${totalPayable}).`,
        'ALLOCATION_MISMATCH',
      );
    }

    const cbAllocations = await trx<DbPayoutClawbackAllocationRow>(
      'partner_payout_clawback_allocations',
    )
      .where({ payout_id: params.payout_id, status: 'reserved' })
      .forUpdate();

    const clawbackDeduction = roundCurrency(
      cbAllocations.reduce((s, c) => s + Number(c.applied_amount), 0),
    );
    if (clawbackDeduction !== roundCurrency(Number(payout.clawback_deduction))) {
      throw new ConflictError(
        `Reserved clawback sum (₹${clawbackDeduction}) does not match payout deduction (₹${payout.clawback_deduction}).`,
        'CLAWBACK_ALLOCATION_MISMATCH',
      );
    }
    const tdsDeduction = roundCurrency(Number(payout.tds_deduction));

    // Step 1: Post complete balanced double-entry journal BEFORE updating sub-ledger statuses
    const journalLines = buildPartnerPayoutJournal({
      partner_id: Number(payout.partner_id),
      partner_name: params.partner_name,
      payout_code: payout.payout_code,
      total_payable: totalPayable,
      clawback_deduction: clawbackDeduction,
      tds_deduction: tdsDeduction,
    });

    const posted = await postBalancedTransaction(trx, {
      transaction_date: input.payout_date,
      description: `Partner payout - ${payout.payout_code} (${params.partner_name})`,
      reference_type: 'partner_payout',
      reference_id: params.payout_id,
      lines: journalLines,
      actor_user_id: params.actor_user_id,
      idempotency_key: input.idempotency_key ?? `payout-paid:${params.payout_id}`,
    });

    // Step 2: Settle ONLY the allocated commissions and quarterly true-ups
    for (const alloc of allocations) {
      const allocAmt = roundCurrency(Number(alloc.allocated_amount));
      if (alloc.source_type === 'partner_commission' && alloc.partner_commission_id) {
        const pc = await trx<DbPartnerCommissionRow>('partner_commissions')
          .where({ id: alloc.partner_commission_id })
          .forUpdate()
          .first();
        if (!pc) throw new NotFoundError(`Allocated commission #${alloc.partner_commission_id} not found.`);
        const nextPaid = roundCurrency(Number(pc.paid_amount) + allocAmt);
        const nextAlloc = roundCurrency(Math.max(0, Number(pc.allocated_amount) - allocAmt));
        const netTotal = roundCurrency(Number(pc.total_amount) - Number(pc.reversed_amount ?? 0));
        const fullyPaid = nextPaid >= netTotal;
        await trx('partner_commissions')
          .where({ id: pc.id })
          .update({
            allocated_amount: nextAlloc,
            paid_amount: nextPaid,
            status: fullyPaid ? 'paid' : 'partially_paid',
            paid_at: fullyPaid ? trx.fn.now() : null,
            updated_at: trx.fn.now(),
          });
      } else if (alloc.source_type === 'quarterly_true_up' && alloc.quarterly_true_up_id) {
        const tu = await trx<DbQuarterlyTrueUpRow>('quarterly_true_ups')
          .where({ id: alloc.quarterly_true_up_id })
          .forUpdate()
          .first();
        if (!tu) throw new NotFoundError(`Allocated true-up #${alloc.quarterly_true_up_id} not found.`);
        const nextPaid = roundCurrency(Number(tu.paid_amount) + allocAmt);
        const nextAlloc = roundCurrency(Math.max(0, Number(tu.allocated_amount) - allocAmt));
        const fullyPaid = nextPaid >= roundCurrency(Number(tu.delta_amount));
        await trx('quarterly_true_ups')
          .where({ id: tu.id })
          .update({
            allocated_amount: nextAlloc,
            paid_amount: nextPaid,
            status: fullyPaid ? 'paid' : 'partially_paid',
            paid_at: fullyPaid ? trx.fn.now() : null,
            updated_at: trx.fn.now(),
          });
      }

      await trx('partner_payout_allocations')
        .where({ id: alloc.id })
        .update({ status: 'paid', updated_at: trx.fn.now() });
    }

    // Step 3: Settle ONLY the reserved clawbacks AFTER ledger transaction succeeded
    for (const cbAlloc of cbAllocations) {
      const cb = await trx<DbClawbackRow>('commission_clawbacks')
        .where({ id: cbAlloc.clawback_id })
        .forUpdate()
        .first();
      if (!cb) throw new NotFoundError(`Clawback #${cbAlloc.clawback_id} not found.`);
      const appliedAmt = roundCurrency(Number(cbAlloc.applied_amount));
      const nextRecovered = roundCurrency(Number(cb.recovered_amount) + appliedAmt);
      const nextOutstanding = roundCurrency(Math.max(0, Number(cb.clawback_amount) - nextRecovered));
      await trx('commission_clawbacks')
        .where({ id: cb.id })
        .update({
          recovered_amount: nextRecovered,
          outstanding_amount: nextOutstanding,
          status: nextOutstanding === 0 ? 'applied_to_payout' : 'partially_recovered',
          applied_to_payout_id: params.payout_id,
          applied_at: trx.fn.now(),
          updated_at: trx.fn.now(),
        });
      await trx('partner_payout_clawback_allocations')
        .where({ id: cbAlloc.id })
        .update({ status: 'applied', updated_at: trx.fn.now() });

      await trx('audit_logs').insert({
        user_type: 'user',
        user_id: params.actor_user_id,
        entity_type: 'commission_clawback',
        entity_id: Number(cb.id),
        action: 'apply',
        old_value: null,
        new_value: JSON.stringify({
          payout_id: params.payout_id,
          applied_amount: appliedAmt,
          outstanding_after: nextOutstanding,
        }),
      });
    }

    // Step 4: Mark payout paid
    await trx('partner_payouts')
      .where({ id: params.payout_id })
      .update({
        status: 'paid',
        payment_mode: input.payment_mode,
        payment_reference: input.payment_reference,
        payout_date: input.payout_date,
        transaction_id: posted.id,
        mark_paid_idempotency_key: input.idempotency_key ?? `payout-paid:${params.payout_id}`,
        paid_by: params.actor_user_id,
        paid_at: trx.fn.now(),
        updated_at: trx.fn.now(),
      });

    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: params.actor_user_id,
      entity_type: 'partner_payout',
      entity_id: params.payout_id,
      action: 'pay',
      old_value: null,
      new_value: JSON.stringify({
        transaction_id: posted.id,
        transaction_code: posted.transaction_code,
        payment_reference: input.payment_reference,
        clawback_deduction: clawbackDeduction,
        tds_deduction: tdsDeduction,
      }),
    });

    return {
      payout_id: params.payout_id,
      transaction_id: posted.id,
      transaction_code: posted.transaction_code,
      reused: false,
    };
  }, existingTrx);
}

/**
 * Bug 1 Fix: Cancelling a pending payout releases ALL reserved commissions,
 * quarterly true-ups, and clawback allocations atomically.
 */
export async function cancelPartnerPayoutTransactional(
  payoutId: number,
  reason: string,
  actorUserId: number,
  existingTrx?: Knex.Transaction,
): Promise<void> {
  await withTransaction(async (trx) => {
    const payout = await trx<DbPayoutRow>('partner_payouts')
      .where({ id: payoutId })
      .forUpdate()
      .first();
    if (!payout) throw new NotFoundError('Payout not found.');
    if (payout.status !== 'pending') {
      throw new ConflictError('Payout can only be cancelled before approval.', 'INVALID_PAYOUT_STATE');
    }

    const allocations = await trx<DbPayoutAllocationRow>('partner_payout_allocations')
      .where({ payout_id: payoutId, status: 'reserved' })
      .forUpdate();

    for (const alloc of allocations) {
      const allocAmt = roundCurrency(Number(alloc.allocated_amount));
      if (alloc.source_type === 'partner_commission' && alloc.partner_commission_id) {
        const pc = await trx<DbPartnerCommissionRow>('partner_commissions')
          .where({ id: alloc.partner_commission_id })
          .forUpdate()
          .first();
        if (pc) {
          const nextAlloc = roundCurrency(Math.max(0, Number(pc.allocated_amount) - allocAmt));
          await trx('partner_commissions')
            .where({ id: pc.id })
            .update({
              allocated_amount: nextAlloc,
              status: Number(pc.paid_amount) > 0 ? 'partially_paid' : 'payable',
              updated_at: trx.fn.now(),
            });
        }
      } else if (alloc.source_type === 'quarterly_true_up' && alloc.quarterly_true_up_id) {
        const tu = await trx<DbQuarterlyTrueUpRow>('quarterly_true_ups')
          .where({ id: alloc.quarterly_true_up_id })
          .forUpdate()
          .first();
        if (tu) {
          const nextAlloc = roundCurrency(Math.max(0, Number(tu.allocated_amount) - allocAmt));
          await trx('quarterly_true_ups')
            .where({ id: tu.id })
            .update({
              allocated_amount: nextAlloc,
              status: Number(tu.paid_amount) > 0 ? 'partially_paid' : 'calculated',
              updated_at: trx.fn.now(),
            });
        }
      }
      await trx('partner_payout_allocations')
        .where({ id: alloc.id })
        .update({ status: 'released', updated_at: trx.fn.now() });
    }

    await trx('partner_payout_clawback_allocations')
      .where({ payout_id: payoutId, status: 'reserved' })
      .update({ status: 'released', updated_at: trx.fn.now() });

    await trx('partner_payouts')
      .where({ id: payoutId })
      .update({
        status: 'cancelled',
        cancelled_by: actorUserId,
        cancelled_at: trx.fn.now(),
        cancellation_reason: reason.trim() || 'Cancelled before approval',
        updated_at: trx.fn.now(),
      });

    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: actorUserId,
      entity_type: 'partner_payout',
      entity_id: payoutId,
      action: 'cancel',
      old_value: null,
      new_value: JSON.stringify({ reason: reason.trim(), released_count: allocations.length }),
    });
  }, existingTrx);
}

/**
 * Bug 2 Fix: Complete idempotent clawback creation (Case A unpaid reversal,
 * Case B paid receivable, and proportional partial refund support).
 */
export async function triggerClawbackTransactional(
  params: {
    partner_name: string;
    booking_code: string;
    actor_user_id: number;
    entry_date: string;
    input: TriggerClawbackInput;
  },
  existingTrx?: Knex.Transaction,
): Promise<{
  clawback_id: number;
  clawback_amount: number;
  refund_ratio: number;
  transaction_code: string;
  reused: boolean;
}> {
  const parsed = triggerClawbackSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid clawback payload.');
  }
  const input = parsed.data;

  return withTransaction(async (trx) => {
    await trx.raw('SELECT pg_advisory_xact_lock(713100, ?)', [input.booking_id]);

    const idempKey =
      input.idempotency_key ??
      (input.reason === 'booking_cancelled' ? `clawback:booking_cancelled:${input.booking_id}` : null);

    if (idempKey) {
      const existing = await trx<DbClawbackRow>('commission_clawbacks')
        .where({ idempotency_key: idempKey })
        .first();
      if (existing) {
        const txn = existing.transaction_id
          ? await trx<DbTransactionRow>('transactions').where({ id: existing.transaction_id }).first()
          : null;
        return {
          clawback_id: Number(existing.id),
          clawback_amount: roundCurrency(Number(existing.clawback_amount)),
          refund_ratio: 1,
          transaction_code: txn?.transaction_code ?? '',
          reused: true,
        };
      }
    }

    if (input.reason === 'booking_cancelled') {
      const dupCancel = await trx<DbClawbackRow>('commission_clawbacks')
        .where({ booking_id: input.booking_id, reason: 'booking_cancelled' })
        .first();
      if (dupCancel) {
        const txn = dupCancel.transaction_id
          ? await trx<DbTransactionRow>('transactions').where({ id: dupCancel.transaction_id }).first()
          : null;
        return {
          clawback_id: Number(dupCancel.id),
          clawback_amount: roundCurrency(Number(dupCancel.clawback_amount)),
          refund_ratio: 1,
          transaction_code: txn?.transaction_code ?? '',
          reused: true,
        };
      }
    }

    const priorRows = await trx<DbClawbackRow>('commission_clawbacks').where({
      booking_id: input.booking_id,
    });
    const priorTotal = roundCurrency(
      priorRows.reduce((s, r) => s + Number(r.clawback_amount), 0),
    );

    const calc =
      input.reason === 'partial_refund' && input.original_booking_amount && input.refund_amount
        ? calculateProportionalClawback({
            original_commission_amount: input.original_commission_amount,
            original_booking_amount: input.original_booking_amount,
            refund_amount: input.refund_amount,
            already_recovered_amount: priorTotal,
          })
        : {
            refund_ratio: 1,
            clawback_amount: roundCurrency(
              Math.max(0, input.original_commission_amount - priorTotal),
            ),
          };

    if (calc.clawback_amount <= 0) {
      throw new ConflictError(
        'Booking commission has already been fully clawed back.',
        'CLAWBACK_EXHAUSTED',
      );
    }

    if (!input.already_paid && input.partner_commission_id) {
      const pc = await trx<DbPartnerCommissionRow>('partner_commissions')
        .where({ id: input.partner_commission_id })
        .forUpdate()
        .first();
      if (!pc) throw new NotFoundError('Referenced partner commission not found.');
      if (Number(pc.allocated_amount) > 0) {
        throw new ConflictError(
          'Commission is currently reserved in an active payout request. Cancel the payout request first.',
          'COMMISSION_RESERVED_IN_PAYOUT',
        );
      }
    }

    const journalLines = buildClawbackJournal({
      partner_id: input.partner_id,
      partner_name: params.partner_name,
      booking_code: params.booking_code,
      amount: calc.clawback_amount,
      already_paid: input.already_paid,
    });

    const posted = await postBalancedTransaction(trx, {
      transaction_date: params.entry_date,
      description: `Clawback - ${params.booking_code} (${input.already_paid ? 'paid receivable' : 'unpaid payable reversal'})`,
      reference_type: 'clawback',
      reference_id: input.booking_id,
      lines: journalLines,
      actor_user_id: params.actor_user_id,
      idempotency_key: idempKey ? `txn:${idempKey}` : null,
    });

    const [created] = await trx<DbClawbackRow>('commission_clawbacks')
      .insert({
        partner_id: input.partner_id,
        partner_commission_id: input.partner_commission_id,
        booking_id: input.booking_id,
        clawback_amount: calc.clawback_amount,
        recovered_amount: 0,
        outstanding_amount: input.already_paid ? calc.clawback_amount : 0,
        refund_ratio: calc.refund_ratio,
        reason: input.reason,
        status: input.already_paid ? 'pending' : 'resolved',
        transaction_id: posted.id,
        idempotency_key: idempKey,
        manual_notes:
          input.days_since_confirm > 30
            ? 'Beyond 30-day window — manual Accountant review required.'
            : null,
        created_by: params.actor_user_id,
      })
      .returning('id');

    if (!input.already_paid && input.partner_commission_id) {
      const pc = await trx<DbPartnerCommissionRow>('partner_commissions')
        .where({ id: input.partner_commission_id })
        .forUpdate()
        .first();
      if (!pc) throw new NotFoundError('Referenced partner commission not found.');
      const nextReversed = roundCurrency(Number(pc.reversed_amount ?? 0) + calc.clawback_amount);
      const isFullyReversed =
        nextReversed + Number(pc.paid_amount) >= roundCurrency(Number(pc.total_amount));
      await trx('partner_commissions')
        .where({ id: input.partner_commission_id })
        .update({
          reversed_amount: nextReversed,
          status: isFullyReversed ? 'reversed' : 'payable',
          updated_at: trx.fn.now(),
        });
    }

    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: params.actor_user_id,
      entity_type: 'commission_clawback',
      entity_id: Number(created!.id),
      action: 'create',
      old_value: null,
      new_value: JSON.stringify({
        booking_id: input.booking_id,
        reason: input.reason,
        clawback_amount: calc.clawback_amount,
        refund_ratio: calc.refund_ratio,
        already_paid: input.already_paid,
        transaction_id: posted.id,
      }),
    });

    return {
      clawback_id: Number(created!.id),
      clawback_amount: calc.clawback_amount,
      refund_ratio: calc.refund_ratio,
      transaction_code: posted.transaction_code,
      reused: false,
    };
  }, existingTrx);
}

/**
 * Bug 3 Fix: Timezone-aware, grace-window-enforced, retry-safe quarterly true-up runner.
 * Assigns bookings by booking_date, includes grace-window confirmations, quarantines
 * post-grace confirmations (late_booking_ids) so finalized true-ups are never silently mutated.
 */
export async function runQuarterlyTrueUpTransactional(
  params: {
    partner_id: number;
    partner_name: string;
    project_id: number;
    commission_rule_id: number;
    period_year: number;
    period_quarter: 1 | 2 | 3 | 4;
    grace_window_days?: number;
    timezone?: string;
    now_iso?: string;
    rule: CommissionRuleCore;
    bookings: ReadonlyArray<EligibleBookingSnapshot & { booking_date: string }>;
    campaigns?: readonly CampaignBonusRuleInput[];
    partner_category?: PartnerCategoryScope;
    advances_already_paid: number;
    actor_user_id: number;
  },
  existingTrx?: Knex.Transaction,
): Promise<{
  true_up_id: number;
  delta_amount: number;
  included_booking_ids: number[];
  excluded_booking_ids: number[];
  late_booking_ids: number[];
  transaction_code: string | null;
  reused: boolean;
}> {
  const parsed = runQuarterlyTrueUpSchema.safeParse({
    partner_id: params.partner_id,
    commission_rule_id: params.commission_rule_id,
    period_year: params.period_year,
    period_quarter: params.period_quarter,
    grace_window_days: params.grace_window_days ?? 5,
    timezone: params.timezone ?? 'Asia/Kolkata',
  });
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid true-up schedule input.');
  }

  const schedule = getQuarterSchedule({
    year: parsed.data.period_year,
    quarter: parsed.data.period_quarter,
    grace_window_days: parsed.data.grace_window_days,
    timezone: parsed.data.timezone,
  });
  const nowIso = params.now_iso ?? new Date().toISOString();
  const windowCheck = canRunQuarterlyTrueUp(schedule, nowIso);
  if (!windowCheck.allowed) {
    throw new ConflictError(
      windowCheck.reason ?? 'True-up grace window is still open.',
      'TRUE_UP_GRACE_WINDOW_OPEN',
    );
  }

  const runKey = `${schedule.run_idempotency_key_prefix}:partner:${params.partner_id}:rule:${params.commission_rule_id}`;

  return withTransaction(async (trx) => {
    await trx.raw('SELECT pg_advisory_xact_lock(713200, ?)', [params.partner_id]);

    const existing = await trx<DbQuarterlyTrueUpRow>('quarterly_true_ups')
      .where({
        partner_id: params.partner_id,
        commission_rule_id: params.commission_rule_id,
        period_year: params.period_year,
        period_quarter: params.period_quarter,
      })
      .first();

    if (existing) {
      const txn = existing.transaction_id
        ? await trx<DbTransactionRow>('transactions').where({ id: existing.transaction_id }).first()
        : null;
      const parseIds = (raw: string | number[] | null): number[] => {
        if (!raw) return [];
        if (Array.isArray(raw)) return raw.map(Number);
        try {
          const parsedIds = JSON.parse(raw);
          return Array.isArray(parsedIds) ? parsedIds.map(Number) : [];
        } catch {
          return [];
        }
      };
      return {
        true_up_id: Number(existing.id),
        delta_amount: roundCurrency(Number(existing.delta_amount)),
        included_booking_ids: parseIds(existing.included_booking_ids),
        excluded_booking_ids: parseIds(existing.excluded_booking_ids),
        late_booking_ids: parseIds(existing.late_booking_ids),
        transaction_code: txn?.transaction_code ?? null,
        reused: true,
      };
    }

    const included: Array<EligibleBookingSnapshot & { booking_date: string }> = [];
    const excludedIds: number[] = [];
    const lateIds: number[] = [];

    for (const booking of params.bookings) {
      const classification = classifyBookingForQuarter({
        booking_date: booking.booking_date,
        confirmed_at: booking.confirmed_at,
        status: booking.status,
        schedule,
      });
      if (classification === 'eligible') {
        included.push(booking);
      } else if (classification === 'late_post_finalization') {
        lateIds.push(booking.booking_id);
      } else if (classification !== 'different_quarter') {
        excludedIds.push(booking.booking_id);
      }
    }

    const calc = calculateCommissionForPeriod({
      rule: params.rule,
      bookings: included,
      campaigns: params.campaigns,
      project_id: params.project_id,
      partner_category: params.partner_category,
    });

    const trueUp = calculateQuarterlyTrueUp({
      partner_id: params.partner_id,
      project_id: params.project_id,
      period_year: params.period_year,
      period_quarter: params.period_quarter,
      total_commission_base: calc.total_commission_base,
      base_commission: calc.base_commission,
      slab_flat_bonus: calc.slab_flat_bonus,
      slab_extra_bonus: calc.slab_extra_bonus,
      campaign_flat_bonus: calc.campaign_flat_bonus,
      campaign_extra_bonus: calc.campaign_extra_bonus,
      advances_already_paid: params.advances_already_paid,
      applied_campaigns: calc.applied_campaigns,
    });

    const baseDelta = roundCurrency(trueUp.base_commission - params.advances_already_paid);
    const slabBonusTotal = roundCurrency(trueUp.slab_flat_bonus + trueUp.slab_extra_bonus);
    const campaignBonusTotal = roundCurrency(
      trueUp.campaign_flat_bonus + trueUp.campaign_extra_bonus,
    );

    const journalLines = buildQuarterlyTrueUpJournal({
      partner_id: params.partner_id,
      partner_name: params.partner_name,
      period_label: schedule.period_label,
      base_true_up_delta: baseDelta,
      slab_bonus_amount: slabBonusTotal,
      campaign_bonus_amount: campaignBonusTotal,
    });

    let posted: { id: number; transaction_code: string } | null = null;
    if (journalLines.length > 0) {
      posted = await postBalancedTransaction(trx, {
        transaction_date: nowIso.slice(0, 10),
        description: `${schedule.period_label} True-Up - ${params.partner_name}`,
        reference_type: 'quarterly_true_up',
        reference_id: params.partner_id,
        lines: journalLines,
        actor_user_id: params.actor_user_id,
        idempotency_key: `txn:${runKey}`,
      });
    }

    const [created] = await trx<DbQuarterlyTrueUpRow>('quarterly_true_ups')
      .insert({
        partner_id: params.partner_id,
        commission_rule_id: params.commission_rule_id,
        period_year: params.period_year,
        period_quarter: params.period_quarter,
        quarter_start_date: schedule.quarter_start_date,
        quarter_end_date: schedule.quarter_end_date,
        grace_window_days: schedule.grace_window_days,
        grace_period_end_date: schedule.grace_period_end_date,
        timezone: schedule.timezone,
        scheduled_run_at: schedule.scheduled_run_at,
        finalized_at: nowIso,
        included_booking_ids: JSON.stringify(included.map((b) => b.booking_id)),
        excluded_booking_ids: JSON.stringify(excludedIds),
        late_booking_ids: JSON.stringify(lateIds),
        total_units: calc.total_units,
        aggregate_base: calc.total_commission_base,
        slab_unlocked: JSON.stringify(calc.selected_slab ?? {}),
        base_commission_due: trueUp.base_commission,
        flat_bonus_due: trueUp.slab_flat_bonus,
        extra_rate_bonus_due: trueUp.slab_extra_bonus,
        campaign_bonuses_due: campaignBonusTotal,
        total_commission_due: trueUp.total_commission_due,
        advances_paid: params.advances_already_paid,
        delta_amount: trueUp.true_up_delta,
        transaction_id: posted?.id ?? null,
        run_idempotency_key: runKey,
        status: 'calculated',
      })
      .returning('id');

    await trx('audit_logs').insert({
      user_type: 'user',
      user_id: params.actor_user_id,
      entity_type: 'quarterly_true_up',
      entity_id: Number(created!.id),
      action: 'create',
      old_value: null,
      new_value: JSON.stringify({
        period_label: schedule.period_label,
        delta_amount: trueUp.true_up_delta,
        included_count: included.length,
        late_booking_ids: lateIds,
        transaction_id: posted?.id ?? null,
      }),
    });

    return {
      true_up_id: Number(created!.id),
      delta_amount: trueUp.true_up_delta,
      included_booking_ids: included.map((b) => b.booking_id),
      excluded_booking_ids: excludedIds,
      late_booking_ids: lateIds,
      transaction_code: posted?.transaction_code ?? null,
      reused: false,
    };
  }, existingTrx);
}

/**
 * Bug 4 Fix: Reverses a posted transaction immutably by creating a NEW balanced
 * transaction swapping every Debit <-> Credit line.
 */
export async function reversePostedTransactionTransactional(
  params: {
    transaction_id: number;
    reason: string;
    entry_date: string;
    actor_user_id: number;
  },
  existingTrx?: Knex.Transaction,
): Promise<{ id: number; transaction_code: string }> {
  const parsed = reverseTransactionSchema.safeParse({ reason: params.reason });
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid reversal reason.');
  }

  return withTransaction(async (trx) => {
    const original = await trx<DbTransactionRow>('transactions')
      .where({ id: params.transaction_id })
      .forUpdate()
      .first();
    if (!original) throw new NotFoundError('Transaction not found.');
    if (original.status !== 'posted') {
      throw new ConflictError('Only posted transactions can be reversed.', 'TRANSACTION_NOT_POSTED');
    }
    if (original.is_reversal) {
      throw new ConflictError('Cannot reverse a reversal transaction.', 'ALREADY_REVERSAL');
    }

    const existingReversal = await trx<DbTransactionRow>('transactions')
      .where({ reversal_of_transaction_id: params.transaction_id })
      .first();
    if (existingReversal) {
      throw new ConflictError('This transaction has already been reversed.', 'ALREADY_REVERSED');
    }

    const origLines = await trx<DbLedgerEntryRow>('ledger_entries').where({
      transaction_id: params.transaction_id,
    });
    const coaRows = await trx<DbCoaRow>('chart_of_accounts').whereIn(
      'id',
      [...new Set(origLines.map((l) => Number(l.account_id)))],
    );
    const idToCode = new Map(coaRows.map((c) => [Number(c.id), c.account_code]));

    const reversedLines = buildReversalJournal(
      origLines.map((l) => ({
        account_code: idToCode.get(Number(l.account_id)) ?? ACCOUNT_CODES.BAD_DEBTS,
        party_type: l.party_type,
        party_id: l.party_id === null ? null : Number(l.party_id),
        debit_amount: Number(l.debit_amount),
        credit_amount: Number(l.credit_amount),
        narration: l.narration ?? '',
      })),
      parsed.data.reason,
    );

    const posted = await postBalancedTransaction(trx, {
      transaction_date: params.entry_date,
      description: `Reversal of ${original.transaction_code}: ${parsed.data.reason}`,
      reference_type: 'reversal',
      reference_id: original.id,
      lines: reversedLines,
      actor_user_id: params.actor_user_id,
      is_reversal: true,
      reversal_of_transaction_id: original.id,
      reversal_reason: parsed.data.reason,
      idempotency_key: `reversal:${original.id}`,
      audit_action: 'reverse',
    });

    return { id: posted.id, transaction_code: posted.transaction_code };
  }, existingTrx);
}
