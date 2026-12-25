import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { financeApi } from '../api/finance-api';
import {
  allocateClawbacksForPayout,
  assertBalancedJournal,
  buildBuilderReceiptJournal,
  buildBuilderReversalJournal,
  buildClawbackJournal,
  buildPartnerPayoutJournal,
  buildQuarterlyTrueUpJournal,
  buildReversalJournal,
  calculatePayoutBreakdown,
  calculateProportionalClawback,
  canRunQuarterlyTrueUp,
  classifyBookingForQuarter,
  getQuarterSchedule,
  roundCurrency,
  type AccountingTransactionRecord,
  type AccountType,
  type ChartOfAccountRecord,
  type JournalLineInput,
  type LedgerEntryRecord,
  type TransactionReferenceType,
} from '@real-estate/shared';
import { buildInitialFinanceSeed } from '../data/mock-finance-data';
import type {
  BuilderCommissionItem,
  ClawbackItem,
  FinanceSettings,
  PartnerCommissionItem,
  PartnerPayoutItem,
  PayoutAllocationItem,
  PayoutClawbackAllocationItem,
  PayoutPaymentMode,
  QuarterlyTrueUpItem,
} from '../types';

export interface FinanceMutationResult {
  ok: boolean;
  error?: string;
  createdId?: number;
  transactionCode?: string;
  reused?: boolean;
}

export interface RequestPayoutOptions {
  selectedCommissionIds?: number[];
  selectedTrueUpIds?: number[];
  idempotencyKey?: string;
}

export interface QuarterlyTrueUpBookingInput {
  booking_id: number;
  booking_date: string;
  confirmed_at: string | null;
  status: string;
}

interface FinanceStoreState {
  accounts: ChartOfAccountRecord[];
  transactions: AccountingTransactionRecord[];
  entries: LedgerEntryRecord[];
  partnerCommissions: PartnerCommissionItem[];
  quarterlyTrueUps: QuarterlyTrueUpItem[];
  builderCommissions: BuilderCommissionItem[];
  payouts: PartnerPayoutItem[];
  payoutAllocations: PayoutAllocationItem[];
  payoutClawbackAllocations: PayoutClawbackAllocationItem[];
  clawbacks: ClawbackItem[];
  settings: FinanceSettings;
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  loadFinanceState: (force?: boolean) => Promise<void>;
  requestPayoutAsync: (
    partnerId: number,
    notes: string,
    options?: RequestPayoutOptions,
  ) => Promise<FinanceMutationResult>;
  approvePayoutAsync: (payoutId: number) => Promise<FinanceMutationResult>;
  markPayoutPaidAsync: (
    payoutId: number,
    input: {
      payment_mode: PayoutPaymentMode;
      payment_reference: string;
      payout_date: string;
      notes: string;
      idempotency_key?: string;
    },
  ) => Promise<FinanceMutationResult>;
  cancelPayoutRequestAsync: (payoutId: number, reason: string) => Promise<FinanceMutationResult>;
  receiveBuilderCommissionAsync: (
    id: number,
    input: {
      received_amount: number;
      tds_deducted: number;
      received_date: string;
      payment_reference: string;
    },
  ) => Promise<FinanceMutationResult>;
  reverseBuilderCommissionAsync: (id: number, reason: string) => Promise<FinanceMutationResult>;
  markClawbackManualInvoiceAsync: (
    id: number,
    invoiceNumber: string,
    notes: string,
  ) => Promise<FinanceMutationResult>;
  reverseTransactionAsync: (txnId: number, reason: string) => Promise<FinanceMutationResult>;
  createManualAdjustmentAsync: (input: {
    description: string;
    debit_account_code: string;
    credit_account_code: string;
    amount: number;
    date: string;
  }) => Promise<FinanceMutationResult>;
  createAccountAsync: (input: {
    account_code: string;
    account_name: string;
    account_type: AccountType;
    account_subtype: string;
  }) => Promise<FinanceMutationResult>;
  updateSettingsAsync: (next: FinanceSettings) => Promise<FinanceMutationResult>;

  requestPayout: (
    partnerId: number,
    notes: string,
    options?: RequestPayoutOptions,
  ) => FinanceMutationResult;
  approvePayout: (payoutId: number, actorName: string) => FinanceMutationResult;
  markPayoutPaid: (
    payoutId: number,
    input: {
      payment_mode: PayoutPaymentMode;
      payment_reference: string;
      payout_date: string;
      notes: string;
      idempotency_key?: string;
    },
    actorName: string,
  ) => FinanceMutationResult;
  cancelPayoutRequest: (payoutId: number, reason: string) => FinanceMutationResult;

  receiveBuilderCommission: (
    builderCommissionId: number,
    input: {
      received_amount: number;
      tds_deducted: number;
      received_date: string;
      payment_reference: string;
    },
    actorName: string,
  ) => FinanceMutationResult;

  reverseBuilderCommission: (
    builderCommissionId: number,
    reason: string,
    actorName: string,
  ) => FinanceMutationResult;

  triggerClawback: (input: {
    partner_id: number;
    partner_name: string;
    booking_id: number;
    booking_code: string;
    partner_commission_id: number | null;
    amount: number;
    already_paid: boolean;
    days_since_confirm: number;
    actor_name: string;
    reason?: 'booking_cancelled' | 'partial_refund' | 'dispute';
    original_booking_amount?: number;
    refund_amount?: number;
    idempotency_key?: string;
  }) => FinanceMutationResult;

  markClawbackManualInvoice: (
    clawbackId: number,
    invoiceNumber: string,
    notes: string,
  ) => FinanceMutationResult;

  postQuarterlyTrueUp: (input: {
    partner_id: number;
    partner_name: string;
    commission_rule_id?: number;
    period_year: number;
    period_quarter: 1 | 2 | 3 | 4;
    base_true_up_delta: number;
    slab_bonus_amount: number;
    campaign_bonus_amount: number;
    now_iso?: string;
    bookings?: QuarterlyTrueUpBookingInput[];
  }) => FinanceMutationResult;

  reverseTransaction: (
    transactionId: number,
    reason: string,
    actorName: string,
  ) => FinanceMutationResult;

  createManualAdjustment: (input: {
    description: string;
    transaction_date: string;
    lines: JournalLineInput[];
    actor_name: string;
  }) => FinanceMutationResult;

  createAccount: (input: {
    account_code: string;
    account_name: string;
    account_type: AccountType;
    account_subtype: string;
  }) => FinanceMutationResult;

  updateSettings: (next: FinanceSettings) => FinanceMutationResult;
  resetDemoData: () => void;
}

/**
 * Helper computing remaining payable liability across partner_commissions and
 * positive quarterly_true_ups for control-account reconciliation against 2001.
 * Includes 'reserved' balances because 2001 is only debited on markPayoutPaid.
 */
export function computeExpectedPartnerPayableSubledger(
  partnerCommissions: readonly PartnerCommissionItem[],
  quarterlyTrueUps: readonly QuarterlyTrueUpItem[],
): number {
  const fromComms = partnerCommissions
    .filter((c) => c.status === 'payable' || c.status === 'reserved' || c.status === 'partially_paid')
    .reduce((sum, c) => sum + (c.total_amount - c.reversed_amount - c.paid_amount), 0);

  const fromTrueUps = quarterlyTrueUps
    .filter(
      (tu) =>
        tu.delta_amount > 0 &&
        (tu.status === 'calculated' || tu.status === 'reserved' || tu.status === 'partially_paid'),
    )
    .reduce((sum, tu) => sum + (tu.delta_amount - tu.paid_amount), 0);

  return roundCurrency(fromComms + fromTrueUps);
}

export function computeExpectedPartnerReceivableSubledger(
  clawbacks: readonly ClawbackItem[],
): number {
  return roundCurrency(
    clawbacks
      .filter((cb) => cb.already_paid)
      .reduce((sum, cb) => sum + cb.outstanding_amount, 0),
  );
}

function appendTransaction(
  state: Pick<FinanceStoreState, 'transactions' | 'entries'>,
  params: {
    date: string;
    description: string;
    reference_type: TransactionReferenceType;
    reference_id: number | null;
    lines: JournalLineInput[];
    actor: string;
    idempotency_key?: string | null;
    is_reversal?: boolean;
    reversal_of_transaction_id?: number | null;
    reversal_reason?: string | null;
  },
): {
  txn: AccountingTransactionRecord;
  transactions: AccountingTransactionRecord[];
  entries: LedgerEntryRecord[];
} {
  assertBalancedJournal(params.lines);

  const nextTxnId = state.transactions.reduce((m, t) => Math.max(m, t.id), 0) + 1;
  const year = params.date.slice(0, 4) || String(new Date().getUTCFullYear());
  const transaction_code = `TXN-${year}-${String(nextTxnId).padStart(5, '0')}`;
  const created_at = new Date().toISOString();

  const txn: AccountingTransactionRecord = {
    id: nextTxnId,
    transaction_code,
    transaction_date: params.date,
    description: params.description,
    reference_type: params.reference_type,
    reference_id: params.reference_id,
    is_reversal: params.is_reversal ?? false,
    reversal_of_transaction_id: params.reversal_of_transaction_id ?? null,
    reversal_reason: params.reversal_reason ?? null,
    status: 'posted',
    idempotency_key: params.idempotency_key ?? null,
    posted_by: params.actor,
    posted_at: created_at,
    created_by: params.actor,
    created_at,
  };

  let nextEntryId = state.entries.reduce((m, e) => Math.max(m, e.id), 0) + 1;
  const newEntries: LedgerEntryRecord[] = params.lines.map((line) => ({
    id: nextEntryId++,
    transaction_id: nextTxnId,
    account_code: line.account_code,
    party_type: line.party_type,
    party_id: line.party_id,
    debit_amount: roundCurrency(line.debit_amount),
    credit_amount: roundCurrency(line.credit_amount),
    narration: line.narration,
    created_at,
  }));

  return {
    txn,
    transactions: [...state.transactions, txn],
    entries: [...state.entries, ...newEntries],
  };
}

const seed = buildInitialFinanceSeed();

export const useFinanceStore = create<FinanceStoreState>((set, get) => ({
  ...seed,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadFinanceState: async (force = false) => {
    const s = get();
    if (!force && (s.isLoading || (s.hasLoaded && !s.error))) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await financeApi.getState();
      set({
        accounts: data.accounts,
        transactions: data.transactions,
        entries: data.entries,
        partnerCommissions: data.partner_commissions,
        quarterlyTrueUps: data.quarterly_true_ups,
        builderCommissions: data.builder_commissions,
        payouts: data.payouts,
        payoutAllocations: data.payout_allocations,
        payoutClawbackAllocations: data.payout_clawback_allocations,
        clawbacks: data.clawbacks,
        settings: data.settings,
        isLoading: false,
        hasLoaded: true,
        error: null,
        isUnauthorized: false,
      });
    } catch (err) {
      const isUnauthorized = err instanceof ApiClientError && err.status === 401;
      set({
        isLoading: false,
        hasLoaded: false,
        isUnauthorized,
        error: isUnauthorized
          ? 'Please sign in as Super Admin to view finance ledger.'
          : err instanceof Error
            ? err.message
            : 'Failed to load finance state.',
      });
    }
  },

  requestPayoutAsync: async (partnerId, notes, options) => {
    try {
      const data = await financeApi.requestPayout({
        partner_id: partnerId,
        notes,
        selected_commission_ids: options?.selectedCommissionIds,
        selected_true_up_ids: options?.selectedTrueUpIds,
        idempotency_key: options?.idempotencyKey,
      });
      set({
        accounts: data.accounts,
        transactions: data.transactions,
        entries: data.entries,
        partnerCommissions: data.partner_commissions,
        quarterlyTrueUps: data.quarterly_true_ups,
        builderCommissions: data.builder_commissions,
        payouts: data.payouts,
        payoutAllocations: data.payout_allocations,
        payoutClawbackAllocations: data.payout_clawback_allocations,
        clawbacks: data.clawbacks,
        settings: data.settings,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to request payout.' };
    }
  },

  approvePayoutAsync: async (payoutId) => {
    try {
      const data = await financeApi.approvePayout(payoutId);
      set({ payouts: data.payouts, payoutAllocations: data.payout_allocations });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to approve payout.' };
    }
  },

  markPayoutPaidAsync: async (payoutId, input) => {
    try {
      const data = await financeApi.markPaid(payoutId, input);
      set({
        accounts: data.accounts,
        transactions: data.transactions,
        entries: data.entries,
        partnerCommissions: data.partner_commissions,
        quarterlyTrueUps: data.quarterly_true_ups,
        payouts: data.payouts,
        payoutAllocations: data.payout_allocations,
        payoutClawbackAllocations: data.payout_clawback_allocations,
        clawbacks: data.clawbacks,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to mark payout paid.' };
    }
  },

  cancelPayoutRequestAsync: async (payoutId, reason) => {
    try {
      const data = await financeApi.cancelPayout(payoutId, reason);
      set({
        partnerCommissions: data.partner_commissions,
        quarterlyTrueUps: data.quarterly_true_ups,
        payouts: data.payouts,
        payoutAllocations: data.payout_allocations,
        payoutClawbackAllocations: data.payout_clawback_allocations,
        clawbacks: data.clawbacks,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to cancel payout.' };
    }
  },

  receiveBuilderCommissionAsync: async (id, input) => {
    try {
      const data = await financeApi.receiveBuilderCommission(id, input);
      set({
        transactions: data.transactions,
        entries: data.entries,
        builderCommissions: data.builder_commissions,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to receive commission.' };
    }
  },

  reverseBuilderCommissionAsync: async (id, reason) => {
    try {
      const data = await financeApi.reverseBuilderCommission(id, reason);
      set({
        transactions: data.transactions,
        entries: data.entries,
        builderCommissions: data.builder_commissions,
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to reverse commission.' };
    }
  },

  markClawbackManualInvoiceAsync: async (id, invoiceNumber, notes) => {
    try {
      const data = await financeApi.markClawbackManualInvoice(id, invoiceNumber, notes);
      set({ clawbacks: data.clawbacks });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to update clawback.' };
    }
  },

  reverseTransactionAsync: async (txnId, reason) => {
    try {
      const data = await financeApi.reverseTransaction(txnId, reason);
      set({ transactions: data.transactions, entries: data.entries });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to reverse transaction.' };
    }
  },

  createManualAdjustmentAsync: async (input) => {
    try {
      const data = await financeApi.createManualAdjustment(input);
      set({ transactions: data.transactions, entries: data.entries });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to post adjustment.' };
    }
  },

  createAccountAsync: async (input) => {
    try {
      const data = await financeApi.createAccount(input);
      set({ accounts: data.accounts });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to create account.' };
    }
  },

  updateSettingsAsync: async (next) => {
    try {
      const data = await financeApi.saveSettings(next);
      set({ settings: data.settings });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to save settings.' };
    }
  },

  requestPayout: (partnerId, notes, options) => {
    const state = get();
    const {
      partnerCommissions,
      quarterlyTrueUps,
      clawbacks,
      payouts,
      payoutAllocations,
      payoutClawbackAllocations,
      settings,
    } = state;

    if (options?.idempotencyKey) {
      const existing = payouts.find((p) => p.idempotency_key === options.idempotencyKey);
      if (existing) {
        return { ok: true, createdId: existing.id, reused: true };
      }
    }

    // Check explicit or default selection of payable commissions (no double allocation)
    const activeCommIds = new Set(
      payoutAllocations
        .filter((a) => a.source_type === 'partner_commission' && (a.status === 'reserved' || a.status === 'paid'))
        .map((a) => a.partner_commission_id!),
    );
    const activeTuIds = new Set(
      payoutAllocations
        .filter((a) => a.source_type === 'quarterly_true_up' && (a.status === 'reserved' || a.status === 'paid'))
        .map((a) => a.quarterly_true_up_id!),
    );

    const selectableComms = partnerCommissions.filter((c) => {
      if (c.partner_id !== partnerId || c.status !== 'payable') return false;
      if (activeCommIds.has(c.id)) return false;
      const remaining = roundCurrency(c.total_amount - c.reversed_amount - c.paid_amount - c.allocated_amount);
      return remaining > 0;
    });

    const selectableTrueUps = quarterlyTrueUps.filter((tu) => {
      if (tu.partner_id !== partnerId || tu.status !== 'calculated' || tu.delta_amount <= 0) return false;
      if (activeTuIds.has(tu.id)) return false;
      const remaining = roundCurrency(tu.delta_amount - tu.paid_amount - tu.allocated_amount);
      return remaining > 0;
    });

    const chosenComms =
      options?.selectedCommissionIds !== undefined
        ? selectableComms.filter((c) => options.selectedCommissionIds!.includes(c.id))
        : selectableComms;
    const chosenTrueUps =
      options?.selectedTrueUpIds !== undefined
        ? selectableTrueUps.filter((tu) => options.selectedTrueUpIds!.includes(tu.id))
        : selectableTrueUps;

    if (
      options?.selectedCommissionIds &&
      chosenComms.length !== options.selectedCommissionIds.length
    ) {
      return {
        ok: false,
        error: 'One or more selected commissions are not payable or are already allocated to an active payout.',
      };
    }
    if (
      options?.selectedTrueUpIds &&
      chosenTrueUps.length !== options.selectedTrueUpIds.length
    ) {
      return {
        ok: false,
        error: 'One or more selected quarterly true-ups are unavailable or already allocated.',
      };
    }

    const totalPayable = roundCurrency(
      chosenComms.reduce(
        (s, c) => s + (c.total_amount - c.reversed_amount - c.paid_amount - c.allocated_amount),
        0,
      ) +
        chosenTrueUps.reduce(
          (s, tu) => s + (tu.delta_amount - tu.paid_amount - tu.allocated_amount),
          0,
        ),
    );
    if (totalPayable <= 0) {
      return { ok: false, error: 'No available payable commissions or quarterly true-ups.' };
    }
    if (totalPayable < settings.min_payout_threshold) {
      return {
        ok: false,
        error: `Minimum payout threshold is ₹${settings.min_payout_threshold}. Selected payable: ₹${totalPayable}.`,
      };
    }

    // Reserve eligible clawbacks FIFO, skipping clawbacks already reserved in another active payout
    const reservedCbIds = new Set(
      payoutClawbackAllocations.filter((a) => a.status === 'reserved').map((a) => a.clawback_id),
    );
    const openClawbacks = clawbacks.filter(
      (cb) =>
        cb.partner_id === partnerId &&
        cb.already_paid &&
        (cb.status === 'pending' || cb.status === 'partially_recovered') &&
        cb.outstanding_amount > 0 &&
        !reservedCbIds.has(cb.id),
    );

    const cbPlan = allocateClawbacksForPayout({
      total_payable: totalPayable,
      open_clawbacks: openClawbacks.map((cb) => ({
        id: cb.id,
        outstanding_amount: cb.outstanding_amount,
        created_at: cb.created_at,
      })),
    });

    const breakdown = calculatePayoutBreakdown({
      total_payable: totalPayable,
      pending_clawback: cbPlan.total_deducted,
      tds_percent: settings.partner_tds_percent,
    });

    const nextPayoutId = payouts.reduce((m, p) => Math.max(m, p.id), 0) + 1;
    const payout_code = `PAYOUT-2026-${String(nextPayoutId).padStart(3, '0')}`;
    const partnerName =
      chosenComms[0]?.partner_name ?? chosenTrueUps[0]?.partner_name ?? `Partner #${partnerId}`;

    let nextAllocId = payoutAllocations.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    const newAllocations: PayoutAllocationItem[] = [
      ...chosenComms.map((c) => {
        const amt = roundCurrency(c.total_amount - c.reversed_amount - c.paid_amount - c.allocated_amount);
        return {
          id: nextAllocId++,
          payout_id: nextPayoutId,
          source_type: 'partner_commission' as const,
          partner_commission_id: c.id,
          quarterly_true_up_id: null,
          label: `${c.booking_code} (Advance)`,
          allocated_amount: amt,
          status: 'reserved' as const,
        };
      }),
      ...chosenTrueUps.map((tu) => {
        const amt = roundCurrency(tu.delta_amount - tu.paid_amount - tu.allocated_amount);
        return {
          id: nextAllocId++,
          payout_id: nextPayoutId,
          source_type: 'quarterly_true_up' as const,
          partner_commission_id: null,
          quarterly_true_up_id: tu.id,
          label: `${tu.period_label} True-Up`,
          allocated_amount: amt,
          status: 'reserved' as const,
        };
      }),
    ];

    let nextCbAllocId = payoutClawbackAllocations.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    const newCbAllocations: PayoutClawbackAllocationItem[] = cbPlan.allocations.map((a) => ({
      id: nextCbAllocId++,
      payout_id: nextPayoutId,
      clawback_id: a.clawback_id,
      applied_amount: a.applied_amount,
      status: 'reserved',
    }));

    const commAllocMap = new Map(chosenComms.map((c) => [c.id, roundCurrency(c.total_amount - c.reversed_amount - c.paid_amount)]));
    const tuAllocMap = new Map(chosenTrueUps.map((tu) => [tu.id, roundCurrency(tu.delta_amount - tu.paid_amount)]));

    set({
      payouts: [
        {
          id: nextPayoutId,
          payout_code,
          partner_id: partnerId,
          partner_name: partnerName,
          total_payable: breakdown.total_payable,
          clawback_deduction: breakdown.clawback_deduction,
          tds_deduction: breakdown.tds_deduction,
          net_amount: breakdown.net_amount,
          payment_mode: null,
          payment_reference: null,
          payout_date: null,
          status: 'pending',
          transaction_id: null,
          idempotency_key: options?.idempotencyKey ?? null,
          mark_paid_idempotency_key: null,
          requested_at: new Date().toISOString(),
          approved_by: null,
          approved_at: null,
          paid_by: null,
          paid_at: null,
          cancellation_reason: null,
          notes: notes.trim(),
        },
        ...payouts,
      ],
      payoutAllocations: [...payoutAllocations, ...newAllocations],
      payoutClawbackAllocations: [...payoutClawbackAllocations, ...newCbAllocations],
      partnerCommissions: partnerCommissions.map((c) =>
        commAllocMap.has(c.id)
          ? { ...c, allocated_amount: commAllocMap.get(c.id)!, status: 'reserved' }
          : c,
      ),
      quarterlyTrueUps: quarterlyTrueUps.map((tu) =>
        tuAllocMap.has(tu.id)
          ? { ...tu, allocated_amount: tuAllocMap.get(tu.id)!, status: 'reserved' }
          : tu,
      ),
    });
    return { ok: true, createdId: nextPayoutId };
  },

  approvePayout: (payoutId, actorName) => {
    const { payouts } = get();
    const target = payouts.find((p) => p.id === payoutId);
    if (!target || target.status !== 'pending') {
      return { ok: false, error: 'Only pending payouts can be approved.' };
    }
    set({
      payouts: payouts.map((p) =>
        p.id === payoutId
          ? { ...p, status: 'approved', approved_by: actorName, approved_at: new Date().toISOString() }
          : p,
      ),
    });
    return { ok: true };
  },

  markPayoutPaid: (payoutId, input, actorName) => {
    const state = get();
    const payout = state.payouts.find((p) => p.id === payoutId);
    if (!payout) {
      return { ok: false, error: 'Payout not found.' };
    }
    // Idempotency guard for repeated mark-paid calls
    if (payout.status === 'paid') {
      if (
        input.idempotency_key &&
        payout.mark_paid_idempotency_key === input.idempotency_key &&
        payout.transaction_id
      ) {
        const txn = state.transactions.find((t) => t.id === payout.transaction_id);
        return { ok: true, transactionCode: txn?.transaction_code, reused: true };
      }
      return { ok: false, error: 'Payout has already been marked paid.' };
    }
    if (payout.status !== 'approved') {
      return { ok: false, error: 'Payout must be approved before marking paid.' };
    }
    if (!input.payment_reference.trim()) {
      return { ok: false, error: 'Payment reference is required.' };
    }

    const reservedAllocs = state.payoutAllocations.filter(
      (a) => a.payout_id === payoutId && a.status === 'reserved',
    );
    const allocSum = roundCurrency(reservedAllocs.reduce((s, a) => s + a.allocated_amount, 0));
    if (reservedAllocs.length === 0 || allocSum !== roundCurrency(payout.total_payable)) {
      return { ok: false, error: 'Reserved payout allocations do not match payout total.' };
    }

    const reservedCbAllocs = state.payoutClawbackAllocations.filter(
      (a) => a.payout_id === payoutId && a.status === 'reserved',
    );
    const cbSum = roundCurrency(reservedCbAllocs.reduce((s, a) => s + a.applied_amount, 0));
    if (cbSum !== roundCurrency(payout.clawback_deduction)) {
      return { ok: false, error: 'Reserved clawback allocations do not match payout deduction.' };
    }

    const lines = buildPartnerPayoutJournal({
      partner_id: payout.partner_id,
      partner_name: payout.partner_name,
      payout_code: payout.payout_code,
      total_payable: payout.total_payable,
      clawback_deduction: cbSum,
      tds_deduction: payout.tds_deduction,
    });

    const idempKey = input.idempotency_key ?? `payout-paid:${payoutId}`;
    const appended = appendTransaction(state, {
      date: input.payout_date,
      description: `Partner payout - ${payout.payout_code} (${payout.partner_name})`,
      reference_type: 'partner_payout',
      reference_id: payout.id,
      lines,
      actor: actorName,
      idempotency_key: idempKey,
    });

    const paidAt = new Date().toISOString();
    const commPaidMap = new Map<number, number>();
    const tuPaidMap = new Map<number, number>();
    for (const a of reservedAllocs) {
      if (a.source_type === 'partner_commission' && a.partner_commission_id) {
        commPaidMap.set(a.partner_commission_id, a.allocated_amount);
      } else if (a.source_type === 'quarterly_true_up' && a.quarterly_true_up_id) {
        tuPaidMap.set(a.quarterly_true_up_id, a.allocated_amount);
      }
    }
    const cbAppliedMap = new Map(reservedCbAllocs.map((a) => [a.clawback_id, a.applied_amount]));

    set({
      transactions: appended.transactions,
      entries: appended.entries,
      payouts: state.payouts.map((p) =>
        p.id === payoutId
          ? {
              ...p,
              status: 'paid',
              payment_mode: input.payment_mode,
              payment_reference: input.payment_reference.trim(),
              payout_date: input.payout_date,
              paid_by: actorName,
              paid_at: paidAt,
              transaction_id: appended.txn.id,
              mark_paid_idempotency_key: idempKey,
              notes: input.notes.trim() || p.notes,
            }
          : p,
      ),
      payoutAllocations: state.payoutAllocations.map((a) =>
        a.payout_id === payoutId && a.status === 'reserved' ? { ...a, status: 'paid' } : a,
      ),
      payoutClawbackAllocations: state.payoutClawbackAllocations.map((a) =>
        a.payout_id === payoutId && a.status === 'reserved' ? { ...a, status: 'applied' } : a,
      ),
      // Bug 1 Fix: update ONLY allocated partner_commissions
      partnerCommissions: state.partnerCommissions.map((c) => {
        const amt = commPaidMap.get(c.id);
        if (amt === undefined) return c;
        const nextPaid = roundCurrency(c.paid_amount + amt);
        const nextAlloc = roundCurrency(Math.max(0, c.allocated_amount - amt));
        const netTotal = roundCurrency(c.total_amount - c.reversed_amount);
        const fullyPaid = nextPaid >= netTotal;
        return {
          ...c,
          allocated_amount: nextAlloc,
          paid_amount: nextPaid,
          status: fullyPaid ? 'paid' : 'partially_paid',
          paid_at: fullyPaid ? paidAt : null,
        };
      }),
      // Bug 1 Fix: update ONLY allocated quarterly_true_ups
      quarterlyTrueUps: state.quarterlyTrueUps.map((tu) => {
        const amt = tuPaidMap.get(tu.id);
        if (amt === undefined) return tu;
        const nextPaid = roundCurrency(tu.paid_amount + amt);
        const nextAlloc = roundCurrency(Math.max(0, tu.allocated_amount - amt));
        const fullyPaid = nextPaid >= tu.delta_amount;
        return {
          ...tu,
          allocated_amount: nextAlloc,
          paid_amount: nextPaid,
          status: fullyPaid ? 'paid' : 'partially_paid',
          paid_at: fullyPaid ? paidAt : null,
        };
      }),
      // Bug 2 Fix: apply exact FIFO recovered amounts AFTER balanced journal entry succeeded
      clawbacks: state.clawbacks.map((cb) => {
        const applied = cbAppliedMap.get(cb.id);
        if (applied === undefined) return cb;
        const nextRecovered = roundCurrency(cb.recovered_amount + applied);
        const nextOutstanding = roundCurrency(Math.max(0, cb.clawback_amount - nextRecovered));
        return {
          ...cb,
          recovered_amount: nextRecovered,
          outstanding_amount: nextOutstanding,
          status: nextOutstanding === 0 ? 'applied_to_payout' : 'partially_recovered',
          applied_to_payout_id: payout.id,
        };
      }),
    });

    return { ok: true, transactionCode: appended.txn.transaction_code, reused: false };
  },

  cancelPayoutRequest: (payoutId, reason) => {
    const state = get();
    const target = state.payouts.find((p) => p.id === payoutId);
    if (!target || target.status !== 'pending') {
      return { ok: false, error: 'Payout request can only be cancelled before approval.' };
    }

    const reservedAllocs = state.payoutAllocations.filter(
      (a) => a.payout_id === payoutId && a.status === 'reserved',
    );
    const commReleaseMap = new Map<number, number>();
    const tuReleaseMap = new Map<number, number>();
    for (const a of reservedAllocs) {
      if (a.source_type === 'partner_commission' && a.partner_commission_id) {
        commReleaseMap.set(a.partner_commission_id, a.allocated_amount);
      } else if (a.source_type === 'quarterly_true_up' && a.quarterly_true_up_id) {
        tuReleaseMap.set(a.quarterly_true_up_id, a.allocated_amount);
      }
    }

    set({
      payouts: state.payouts.map((p) =>
        p.id === payoutId
          ? { ...p, status: 'cancelled', cancellation_reason: reason.trim() || 'Cancelled by partner' }
          : p,
      ),
      payoutAllocations: state.payoutAllocations.map((a) =>
        a.payout_id === payoutId && a.status === 'reserved' ? { ...a, status: 'released' } : a,
      ),
      payoutClawbackAllocations: state.payoutClawbackAllocations.map((a) =>
        a.payout_id === payoutId && a.status === 'reserved' ? { ...a, status: 'released' } : a,
      ),
      partnerCommissions: state.partnerCommissions.map((c) => {
        const released = commReleaseMap.get(c.id);
        if (released === undefined) return c;
        return {
          ...c,
          allocated_amount: roundCurrency(Math.max(0, c.allocated_amount - released)),
          status: c.paid_amount > 0 ? 'partially_paid' : 'payable',
        };
      }),
      quarterlyTrueUps: state.quarterlyTrueUps.map((tu) => {
        const released = tuReleaseMap.get(tu.id);
        if (released === undefined) return tu;
        return {
          ...tu,
          allocated_amount: roundCurrency(Math.max(0, tu.allocated_amount - released)),
          status: tu.paid_amount > 0 ? 'partially_paid' : 'calculated',
        };
      }),
    });
    return { ok: true };
  },

  receiveBuilderCommission: (builderCommissionId, input, actorName) => {
    const state = get();
    const bc = state.builderCommissions.find((b) => b.id === builderCommissionId);
    if (!bc || bc.status === 'reversed') {
      return { ok: false, error: 'Builder commission not found or already reversed.' };
    }
    if (input.received_amount <= 0) {
      return { ok: false, error: 'Received amount must be > 0.' };
    }
    if (input.tds_deducted < 0 || input.tds_deducted > input.received_amount) {
      return { ok: false, error: 'TDS deducted cannot exceed received amount.' };
    }

    const lines = buildBuilderReceiptJournal({
      builder_id: bc.builder_id,
      builder_name: bc.builder_name,
      booking_code: bc.booking_code,
      gross_settled: input.received_amount,
      tds_deducted: input.tds_deducted,
    });

    const appended = appendTransaction(state, {
      date: input.received_date,
      description: `Builder commission receipt - ${bc.builder_name} - ${bc.booking_code}`,
      reference_type: 'builder_commission',
      reference_id: bc.id,
      lines,
      actor: actorName,
    });

    const nextReceived = roundCurrency(bc.received_amount + input.received_amount);
    const nextTds = roundCurrency(bc.tds_deducted + input.tds_deducted);
    const nextStatus = nextReceived >= bc.expected_amount ? 'received' : 'partial';

    // NOTE (Q3): NO partner commission update here — partner commissions are independent!
    set({
      transactions: appended.transactions,
      entries: appended.entries,
      builderCommissions: state.builderCommissions.map((item) =>
        item.id === builderCommissionId
          ? {
              ...item,
              received_amount: nextReceived,
              tds_deducted: nextTds,
              received_date: input.received_date,
              payment_reference: input.payment_reference.trim(),
              status: nextStatus,
              receipt_transaction_id: appended.txn.id,
            }
          : item,
      ),
    });

    return { ok: true, transactionCode: appended.txn.transaction_code };
  },

  reverseBuilderCommission: (builderCommissionId, reason, actorName) => {
    const state = get();
    const bc = state.builderCommissions.find((b) => b.id === builderCommissionId);
    if (!bc || bc.status === 'reversed') {
      return { ok: false, error: 'Cannot reverse this builder commission.' };
    }

    const cashReceived = bc.received_amount > 0;
    const lines = buildBuilderReversalJournal({
      builder_id: bc.builder_id,
      builder_name: bc.builder_name,
      booking_code: bc.booking_code,
      amount: cashReceived ? bc.received_amount : bc.expected_amount,
      cash_already_received: cashReceived,
    });

    const appended = appendTransaction(state, {
      date: new Date().toISOString().slice(0, 10),
      description: `Builder commission reversal - ${bc.booking_code} (${reason})`,
      reference_type: 'builder_commission',
      reference_id: bc.id,
      lines,
      actor: actorName,
    });

    set({
      transactions: appended.transactions,
      entries: appended.entries,
      builderCommissions: state.builderCommissions.map((item) =>
        item.id === builderCommissionId
          ? { ...item, status: 'reversed', reversal_transaction_id: appended.txn.id }
          : item,
      ),
    });
    return { ok: true, transactionCode: appended.txn.transaction_code };
  },

  triggerClawback: (input) => {
    const state = get();
    const reason = input.reason ?? 'booking_cancelled';
    const idempKey =
      input.idempotency_key ??
      (reason === 'booking_cancelled' ? `clawback:booking_cancelled:${input.booking_id}` : null);

    // Duplicate cancellation / idempotency guard
    if (idempKey) {
      const existing = state.clawbacks.find((cb) => cb.idempotency_key === idempKey);
      if (existing) {
        const txn = state.transactions.find((t) => t.id === existing.transaction_id);
        return {
          ok: true,
          createdId: existing.id,
          transactionCode: txn?.transaction_code,
          reused: true,
        };
      }
    }
    if (reason === 'booking_cancelled') {
      const dupCancel = state.clawbacks.find(
        (cb) => cb.booking_id === input.booking_id && cb.reason === 'booking_cancelled',
      );
      if (dupCancel) {
        const txn = state.transactions.find((t) => t.id === dupCancel.transaction_id);
        return {
          ok: true,
          createdId: dupCancel.id,
          transactionCode: txn?.transaction_code,
          reused: true,
        };
      }
    }

    const priorTotal = roundCurrency(
      state.clawbacks
        .filter((cb) => cb.booking_id === input.booking_id)
        .reduce((s, cb) => s + cb.clawback_amount, 0),
    );

    const calc =
      reason === 'partial_refund' && input.original_booking_amount && input.refund_amount
        ? calculateProportionalClawback({
            original_commission_amount: input.amount,
            original_booking_amount: input.original_booking_amount,
            refund_amount: input.refund_amount,
            already_recovered_amount: priorTotal,
          })
        : {
            refund_ratio: 1,
            clawback_amount: roundCurrency(Math.max(0, input.amount - priorTotal)),
          };

    if (calc.clawback_amount <= 0) {
      return { ok: false, error: 'Booking commission has already been fully clawed back.' };
    }

    if (!input.already_paid && input.partner_commission_id) {
      const pc = state.partnerCommissions.find((p) => p.id === input.partner_commission_id);
      if (!pc) return { ok: false, error: 'Referenced partner commission not found.' };
      if (pc.allocated_amount > 0) {
        return {
          ok: false,
          error: 'Commission is reserved in an active payout request. Cancel the payout request first.',
        };
      }
    }

    const beyondWindow = input.days_since_confirm > 30;
    const lines = buildClawbackJournal({
      partner_id: input.partner_id,
      partner_name: input.partner_name,
      booking_code: input.booking_code,
      amount: calc.clawback_amount,
      already_paid: input.already_paid,
    });

    const appended = appendTransaction(state, {
      date: new Date().toISOString().slice(0, 10),
      description: `Clawback - ${input.booking_code} (${input.already_paid ? 'paid receivable' : 'unpaid payable reversal'})`,
      reference_type: 'clawback',
      reference_id: input.booking_id,
      lines,
      actor: input.actor_name,
      idempotency_key: idempKey ? `txn:${idempKey}` : null,
    });

    const nextId = state.clawbacks.reduce((m, c) => Math.max(m, c.id), 0) + 1;
    set({
      transactions: appended.transactions,
      entries: appended.entries,
      clawbacks: [
        {
          id: nextId,
          partner_id: input.partner_id,
          partner_name: input.partner_name,
          booking_id: input.booking_id,
          booking_code: input.booking_code,
          partner_commission_id: input.partner_commission_id,
          clawback_amount: calc.clawback_amount,
          recovered_amount: 0,
          outstanding_amount: input.already_paid ? calc.clawback_amount : 0,
          refund_ratio: calc.refund_ratio,
          reason,
          already_paid: input.already_paid,
          beyond_window_manual: beyondWindow,
          status: input.already_paid ? 'pending' : 'resolved',
          transaction_id: appended.txn.id,
          idempotency_key: idempKey,
          applied_to_payout_id: null,
          manual_invoice_number: null,
          manual_notes: beyondWindow ? 'Beyond 30-day window — manual Accountant review required.' : '',
          created_at: new Date().toISOString(),
        },
        ...state.clawbacks,
      ],
      partnerCommissions:
        !input.already_paid && input.partner_commission_id
          ? state.partnerCommissions.map((pc) => {
              if (pc.id !== input.partner_commission_id) return pc;
              const nextReversed = roundCurrency(pc.reversed_amount + calc.clawback_amount);
              const fullyReversed = nextReversed + pc.paid_amount >= pc.total_amount;
              return {
                ...pc,
                reversed_amount: nextReversed,
                status: fullyReversed ? 'reversed' : 'payable',
              };
            })
          : state.partnerCommissions,
    });

    return { ok: true, createdId: nextId, transactionCode: appended.txn.transaction_code, reused: false };
  },

  markClawbackManualInvoice: (clawbackId, invoiceNumber, notes) => {
    const { clawbacks } = get();
    if (!invoiceNumber.trim()) return { ok: false, error: 'Invoice number is required.' };
    set({
      clawbacks: clawbacks.map((cb) =>
        cb.id === clawbackId
          ? {
              ...cb,
              status: 'manual_invoice',
              manual_invoice_number: invoiceNumber.trim(),
              manual_notes: notes.trim(),
            }
          : cb,
      ),
    });
    return { ok: true };
  },

  postQuarterlyTrueUp: (input) => {
    const state = get();
    const ruleId = input.commission_rule_id ?? 1;
    const schedule = getQuarterSchedule({
      year: input.period_year,
      quarter: input.period_quarter,
      grace_window_days: state.settings.true_up_window_days,
      timezone: state.settings.timezone,
    });

    const nowIso = input.now_iso ?? new Date().toISOString();
    const windowCheck = canRunQuarterlyTrueUp(schedule, nowIso);
    if (!windowCheck.allowed) {
      return { ok: false, error: windowCheck.reason ?? 'Grace window has not closed yet.' };
    }

    const runKey = `${schedule.run_idempotency_key_prefix}:partner:${input.partner_id}:rule:${ruleId}`;
    const existing = state.quarterlyTrueUps.find(
      (tu) =>
        tu.partner_id === input.partner_id &&
        tu.commission_rule_id === ruleId &&
        tu.period_year === input.period_year &&
        tu.period_quarter === input.period_quarter,
    );
    if (existing) {
      return {
        ok: false,
        error: `True-up for ${input.partner_name} (${schedule.period_label}) already posted.`,
      };
    }

    const includedIds: number[] = [];
    const excludedIds: number[] = [];
    const lateIds: number[] = [];
    for (const b of input.bookings ?? []) {
      const cls = classifyBookingForQuarter({
        booking_date: b.booking_date,
        confirmed_at: b.confirmed_at,
        status: b.status,
        schedule,
      });
      if (cls === 'eligible') includedIds.push(b.booking_id);
      else if (cls === 'late_post_finalization') lateIds.push(b.booking_id);
      else if (cls !== 'different_quarter') excludedIds.push(b.booking_id);
    }

    const lines = buildQuarterlyTrueUpJournal({
      partner_id: input.partner_id,
      partner_name: input.partner_name,
      period_label: schedule.period_label,
      base_true_up_delta: input.base_true_up_delta,
      slab_bonus_amount: input.slab_bonus_amount,
      campaign_bonus_amount: input.campaign_bonus_amount,
    });
    if (lines.length === 0) {
      return { ok: true }; // Zero delta -> no ledger entry
    }

    const totalDelta = roundCurrency(
      input.base_true_up_delta + input.slab_bonus_amount + input.campaign_bonus_amount,
    );

    const appended = appendTransaction(state, {
      date: nowIso.slice(0, 10),
      description: `${schedule.period_label} True-Up - ${input.partner_name}`,
      reference_type: 'quarterly_true_up',
      reference_id: input.partner_id,
      lines,
      actor: 'System',
      idempotency_key: `txn:${runKey}`,
    });

    const nextTuId = state.quarterlyTrueUps.reduce((m, tu) => Math.max(m, tu.id), 0) + 1;
    set({
      transactions: appended.transactions,
      entries: appended.entries,
      quarterlyTrueUps: [
        {
          id: nextTuId,
          partner_id: input.partner_id,
          partner_name: input.partner_name,
          commission_rule_id: ruleId,
          period_year: input.period_year,
          period_quarter: input.period_quarter,
          period_label: schedule.period_label,
          quarter_start_date: schedule.quarter_start_date,
          quarter_end_date: schedule.quarter_end_date,
          grace_window_days: schedule.grace_window_days,
          grace_period_end_date: schedule.grace_period_end_date,
          timezone: schedule.timezone,
          scheduled_run_at: schedule.scheduled_run_at,
          finalized_at: nowIso,
          included_booking_ids: includedIds,
          excluded_booking_ids: excludedIds,
          late_booking_ids: lateIds,
          base_true_up_delta: input.base_true_up_delta,
          slab_bonus_amount: input.slab_bonus_amount,
          campaign_bonus_amount: input.campaign_bonus_amount,
          delta_amount: totalDelta,
          allocated_amount: 0,
          paid_amount: 0,
          status: 'calculated',
          transaction_id: appended.txn.id,
          run_idempotency_key: runKey,
          paid_at: null,
        },
        ...state.quarterlyTrueUps,
      ],
    });
    return { ok: true, createdId: nextTuId, transactionCode: appended.txn.transaction_code };
  },

  reverseTransaction: (transactionId, reason, actorName) => {
    const state = get();
    const original = state.transactions.find((t) => t.id === transactionId);
    if (!original) return { ok: false, error: 'Transaction not found.' };
    if (original.is_reversal) return { ok: false, error: 'Cannot reverse a reversal transaction.' };
    const alreadyReversed = state.transactions.some((t) => t.reversal_of_transaction_id === transactionId);
    if (alreadyReversed) return { ok: false, error: 'This transaction has already been reversed.' };
    if (reason.trim().length < 5) return { ok: false, error: 'Reversal reason must be at least 5 characters.' };

    const origLines = state.entries.filter((e) => e.transaction_id === transactionId);
    const reversedLines = buildReversalJournal(origLines, reason.trim());

    const appended = appendTransaction(state, {
      date: new Date().toISOString().slice(0, 10),
      description: `Reversal of ${original.transaction_code}: ${reason.trim()}`,
      reference_type: 'reversal',
      reference_id: original.id,
      lines: reversedLines,
      actor: actorName,
      is_reversal: true,
      reversal_of_transaction_id: original.id,
      reversal_reason: reason.trim(),
      idempotency_key: `reversal:${original.id}`,
    });

    set({ transactions: appended.transactions, entries: appended.entries });
    return { ok: true, transactionCode: appended.txn.transaction_code };
  },

  createManualAdjustment: (input) => {
    const state = get();
    try {
      const appended = appendTransaction(state, {
        date: input.transaction_date,
        description: input.description.trim(),
        reference_type: 'adjustment',
        reference_id: null,
        lines: input.lines,
        actor: input.actor_name,
      });
      set({ transactions: appended.transactions, entries: appended.entries });
      return { ok: true, transactionCode: appended.txn.transaction_code };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Unbalanced adjustment entry.' };
    }
  },

  createAccount: (input) => {
    const { accounts } = get();
    const code = input.account_code.trim();
    if (accounts.some((a) => a.account_code === code)) {
      return { ok: false, error: `Account code ${code} already exists.` };
    }
    const nextId = accounts.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    set({
      accounts: [
        ...accounts,
        {
          id: nextId,
          account_code: code,
          account_name: input.account_name.trim(),
          account_type: input.account_type,
          account_subtype: input.account_subtype.trim() || 'other',
          is_system: false,
          is_active: true,
        },
      ],
    });
    return { ok: true, createdId: nextId };
  },

  updateSettings: (next) => {
    if (next.min_payout_threshold < 0) return { ok: false, error: 'Min payout cannot be negative.' };
    if (next.partner_tds_percent < 0 || next.partner_tds_percent > 30) {
      return { ok: false, error: 'Partner TDS must be between 0% and 30%.' };
    }
    if (next.builder_tds_percent < 0 || next.builder_tds_percent > 30) {
      return { ok: false, error: 'Builder TDS must be between 0% and 30%.' };
    }
    if (!Number.isInteger(next.true_up_window_days) || next.true_up_window_days < 0 || next.true_up_window_days > 30) {
      return { ok: false, error: 'True-up grace window must be an integer between 0 and 30 days.' };
    }
    set({ settings: next });
    return { ok: true };
  },

  resetDemoData: () => {
    const fresh = buildInitialFinanceSeed();
    set({ ...fresh });
  },
}));
