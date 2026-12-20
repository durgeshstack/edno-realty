import { roundCurrency } from './commission.js';

/**
 * Shared Double-Entry Accounting & Payout Engine (Responsibility #13)
 *
 * Guarantees:
 * - Every transaction has >= 2 lines, strictly one side > 0 per line, and
 *   total Debits === total Credits (rounded to paise).
 * - Partner commission is IMMEDIATELY payable on booking confirmation (D-18 overridden;
 *   NOT gated on builder commission receipt).
 * - Payout TDS is computed on net payable after clawback deduction; never negative.
 * - Immutable ledger: reversals create a new balanced transaction swapping Dr <-> Cr.
 * - Trial Balance, Balance Sheet (Assets = Liabilities + Equity), P&L, Party Sub-Ledgers,
 *   and Reconciliation checks are all computed directly from posted ledger entries.
 */

export type AccountType = 'asset' | 'liability' | 'income' | 'expense' | 'equity';

export type PartyType = 'builder' | 'partner' | 'company';

export type TransactionReferenceType =
  | 'booking'
  | 'partner_commission'
  | 'partner_payout'
  | 'builder_commission'
  | 'clawback'
  | 'quarterly_true_up'
  | 'tds_payment'
  | 'adjustment'
  | 'reversal'
  | 'opening_capital';

export const ACCOUNT_CODES = {
  BANK: '1001',
  CASH: '1002',
  RECEIVABLE_BUILDER: '1010',
  RECEIVABLE_PARTNER: '1020',
  TDS_RECEIVABLE: '1030',
  GST_INPUT_CREDIT: '1040',
  PAYABLE_PARTNER: '2001',
  PAYABLE_BUILDER: '2010',
  TDS_PAYABLE: '2020',
  GST_PAYABLE: '2030',
  RETAINED_EARNINGS: '3001',
  CAPITAL_ACCOUNT: '3002',
  COMMISSION_INCOME_BUILDER: '4001',
  COMMISSION_INCOME_OTHER: '4002',
  PARTNER_COMMISSION_RECOVERY: '4010',
  PARTNER_COMMISSION_EXPENSE: '5001',
  PARTNER_COMMISSION_TRUE_UP: '5002',
  PARTNER_COMMISSION_BONUSES: '5003',
  BAD_DEBTS: '5010',
} as const;

export type AccountCode = (typeof ACCOUNT_CODES)[keyof typeof ACCOUNT_CODES];

export interface ChartOfAccountRecord {
  id: number;
  account_code: string;
  account_name: string;
  account_type: AccountType;
  account_subtype: string;
  is_system: boolean;
  is_active: boolean;
}

export const SEED_CHART_OF_ACCOUNTS: ChartOfAccountRecord[] = [
  { id: 1, account_code: '1001', account_name: 'Bank Account', account_type: 'asset', account_subtype: 'current_asset', is_system: true, is_active: true },
  { id: 2, account_code: '1002', account_name: 'Cash in Hand', account_type: 'asset', account_subtype: 'current_asset', is_system: true, is_active: true },
  { id: 3, account_code: '1010', account_name: 'Receivable from Builder', account_type: 'asset', account_subtype: 'current_asset', is_system: true, is_active: true },
  { id: 4, account_code: '1020', account_name: 'Receivable from Partner', account_type: 'asset', account_subtype: 'current_asset', is_system: true, is_active: true },
  { id: 5, account_code: '1030', account_name: 'TDS Receivable', account_type: 'asset', account_subtype: 'current_asset', is_system: true, is_active: true },
  { id: 6, account_code: '1040', account_name: 'GST Input Credit', account_type: 'asset', account_subtype: 'current_asset', is_system: true, is_active: true },
  { id: 7, account_code: '2001', account_name: 'Payable to Partner', account_type: 'liability', account_subtype: 'current_liability', is_system: true, is_active: true },
  { id: 8, account_code: '2010', account_name: 'Payable to Builder', account_type: 'liability', account_subtype: 'current_liability', is_system: true, is_active: true },
  { id: 9, account_code: '2020', account_name: 'TDS Payable', account_type: 'liability', account_subtype: 'current_liability', is_system: true, is_active: true },
  { id: 10, account_code: '2030', account_name: 'GST Payable', account_type: 'liability', account_subtype: 'current_liability', is_system: true, is_active: true },
  { id: 11, account_code: '3001', account_name: 'Retained Earnings', account_type: 'equity', account_subtype: 'equity', is_system: true, is_active: true },
  { id: 12, account_code: '3002', account_name: 'Capital Account', account_type: 'equity', account_subtype: 'equity', is_system: true, is_active: true },
  { id: 13, account_code: '4001', account_name: 'Commission Income - Builder', account_type: 'income', account_subtype: 'operating_income', is_system: true, is_active: true },
  { id: 14, account_code: '4002', account_name: 'Commission Income - Other', account_type: 'income', account_subtype: 'other_income', is_system: true, is_active: true },
  { id: 15, account_code: '4010', account_name: 'Partner Commission Recovery', account_type: 'income', account_subtype: 'contra_expense', is_system: true, is_active: true },
  { id: 16, account_code: '5001', account_name: 'Partner Commission Expense', account_type: 'expense', account_subtype: 'direct_expense', is_system: true, is_active: true },
  { id: 17, account_code: '5002', account_name: 'Partner Commission - True-Up', account_type: 'expense', account_subtype: 'direct_expense', is_system: true, is_active: true },
  { id: 18, account_code: '5003', account_name: 'Partner Commission - Bonuses', account_type: 'expense', account_subtype: 'direct_expense', is_system: true, is_active: true },
  { id: 19, account_code: '5010', account_name: 'Bad Debts', account_type: 'expense', account_subtype: 'operating_expense', is_system: true, is_active: true },
];

export interface JournalLineInput {
  account_code: string;
  party_type: PartyType | null;
  party_id: number | null;
  debit_amount: number;
  credit_amount: number;
  narration: string;
}

export interface AccountingTransactionRecord {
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
  idempotency_key?: string | null;
  posted_by?: string | null;
  posted_at?: string | null;
  created_by: string;
  created_at: string;
}

export interface LedgerEntryRecord {
  id: number;
  transaction_id: number;
  account_code: string;
  party_type: PartyType | null;
  party_id: number | null;
  debit_amount: number;
  credit_amount: number;
  narration: string;
  created_at: string;
}

/**
 * Validates that a journal entry satisfies core double-entry invariants.
 * Throws immediately on any imbalance or invalid line.
 */
export function assertBalancedJournal(lines: readonly JournalLineInput[]): {
  total_debit: number;
  total_credit: number;
} {
  if (lines.length < 2) {
    throw new Error('A double-entry transaction requires at least 2 ledger lines.');
  }

  let totalDebit = 0;
  let totalCredit = 0;

  for (const [idx, line] of lines.entries()) {
    const dr = roundCurrency(line.debit_amount);
    const cr = roundCurrency(line.credit_amount);
    if ((dr > 0 && cr > 0) || (dr <= 0 && cr <= 0)) {
      throw new Error(`Ledger line #${idx + 1} (${line.account_code}) must have strictly one side > 0.`);
    }
    if (
      (line.account_code === ACCOUNT_CODES.RECEIVABLE_BUILDER ||
        line.account_code === ACCOUNT_CODES.PAYABLE_BUILDER) &&
      (line.party_type !== 'builder' || line.party_id === null)
    ) {
      throw new Error(`Account ${line.account_code} requires party_type='builder' and party_id.`);
    }
    if (
      (line.account_code === ACCOUNT_CODES.RECEIVABLE_PARTNER ||
        line.account_code === ACCOUNT_CODES.PAYABLE_PARTNER) &&
      (line.party_type !== 'partner' || line.party_id === null)
    ) {
      throw new Error(`Account ${line.account_code} requires party_type='partner' and party_id.`);
    }
    totalDebit = roundCurrency(totalDebit + dr);
    totalCredit = roundCurrency(totalCredit + cr);
  }

  if (totalDebit !== totalCredit) {
    throw new Error(`Transaction is unbalanced: total debit=${totalDebit} != total credit=${totalCredit}.`);
  }

  return { total_debit: totalDebit, total_credit: totalCredit };
}

/** Flow 1a: Booking Confirmed → Partner Commission Advance (immediately payable, no builder gate) */
export function buildPartnerAdvanceJournal(params: {
  partner_id: number;
  partner_name: string;
  booking_code: string;
  amount: number;
}): JournalLineInput[] {
  const amt = roundCurrency(params.amount);
  const lines: JournalLineInput[] = [
    {
      account_code: ACCOUNT_CODES.PARTNER_COMMISSION_EXPENSE,
      party_type: 'company',
      party_id: null,
      debit_amount: amt,
      credit_amount: 0,
      narration: `Partner commission advance - ${params.partner_name} (${params.booking_code})`,
    },
    {
      account_code: ACCOUNT_CODES.PAYABLE_PARTNER,
      party_type: 'partner',
      party_id: params.partner_id,
      debit_amount: 0,
      credit_amount: amt,
      narration: `Payable to ${params.partner_name} - ${params.booking_code} advance`,
    },
  ];
  assertBalancedJournal(lines);
  return lines;
}

/** Flow 1b: Booking Confirmed → Builder Commission Receivable */
export function buildBuilderReceivableJournal(params: {
  builder_id: number;
  builder_name: string;
  booking_code: string;
  amount: number;
}): JournalLineInput[] {
  const amt = roundCurrency(params.amount);
  const lines: JournalLineInput[] = [
    {
      account_code: ACCOUNT_CODES.RECEIVABLE_BUILDER,
      party_type: 'builder',
      party_id: params.builder_id,
      debit_amount: amt,
      credit_amount: 0,
      narration: `Receivable - ${params.builder_name} - ${params.booking_code}`,
    },
    {
      account_code: ACCOUNT_CODES.COMMISSION_INCOME_BUILDER,
      party_type: 'company',
      party_id: null,
      debit_amount: 0,
      credit_amount: amt,
      narration: `Commission income earned - ${params.builder_name} (${params.booking_code})`,
    },
  ];
  assertBalancedJournal(lines);
  return lines;
}

/** Flow 2: Builder Commission Receipt (full or partial + TDS Receivable) */
export function buildBuilderReceiptJournal(params: {
  builder_id: number;
  builder_name: string;
  booking_code: string;
  gross_settled: number;
  tds_deducted: number;
}): JournalLineInput[] {
  const gross = roundCurrency(params.gross_settled);
  const tds = roundCurrency(params.tds_deducted);
  if (tds < 0 || tds > gross) {
    throw new Error('TDS deducted must be between 0 and gross settled amount.');
  }
  const netCash = roundCurrency(gross - tds);
  const lines: JournalLineInput[] = [];

  if (netCash > 0) {
    lines.push({
      account_code: ACCOUNT_CODES.BANK,
      party_type: 'company',
      party_id: null,
      debit_amount: netCash,
      credit_amount: 0,
      narration: `Received from ${params.builder_name} (net of TDS) - ${params.booking_code}`,
    });
  }
  if (tds > 0) {
    lines.push({
      account_code: ACCOUNT_CODES.TDS_RECEIVABLE,
      party_type: 'company',
      party_id: null,
      debit_amount: tds,
      credit_amount: 0,
      narration: `TDS deducted by ${params.builder_name} - ${params.booking_code}`,
    });
  }
  lines.push({
    account_code: ACCOUNT_CODES.RECEIVABLE_BUILDER,
    party_type: 'builder',
    party_id: params.builder_id,
    debit_amount: 0,
    credit_amount: gross,
    narration: `Settlement of receivable - ${params.booking_code}`,
  });

  assertBalancedJournal(lines);
  return lines;
}

/**
 * Pure payout breakdown calculator (reused by Partner Portal, Accountant UI, and backend).
 * TDS is applied strictly to the net cash payable AFTER deducting pending clawbacks.
 */
export function calculatePayoutBreakdown(params: {
  total_payable: number;
  pending_clawback: number;
  tds_percent: number;
}): {
  total_payable: number;
  clawback_deduction: number;
  taxable_net: number;
  tds_deduction: number;
  net_amount: number;
} {
  const totalPayable = roundCurrency(Math.max(0, params.total_payable));
  const pendingClawback = roundCurrency(Math.max(0, params.pending_clawback));
  const clawbackDeduction = roundCurrency(Math.min(totalPayable, pendingClawback));
  const taxableNet = roundCurrency(totalPayable - clawbackDeduction);
  const tdsDeduction = roundCurrency((taxableNet * Math.max(0, params.tds_percent)) / 100);
  const netAmount = roundCurrency(taxableNet - tdsDeduction);

  return {
    total_payable: totalPayable,
    clawback_deduction: clawbackDeduction,
    taxable_net: taxableNet,
    tds_deduction: tdsDeduction,
    net_amount: netAmount,
  };
}

/** Flow 3: Partner Payout (with optional clawback recovery & TDS Payable) */
export function buildPartnerPayoutJournal(params: {
  partner_id: number;
  partner_name: string;
  payout_code: string;
  total_payable: number;
  clawback_deduction: number;
  tds_deduction: number;
}): JournalLineInput[] {
  const gross = roundCurrency(params.total_payable);
  const clawback = roundCurrency(params.clawback_deduction);
  const tds = roundCurrency(params.tds_deduction);
  const netCash = roundCurrency(gross - clawback - tds);
  if (netCash < 0) {
    throw new Error('Net payout amount cannot be negative.');
  }

  const lines: JournalLineInput[] = [
    {
      account_code: ACCOUNT_CODES.PAYABLE_PARTNER,
      party_type: 'partner',
      party_id: params.partner_id,
      debit_amount: gross,
      credit_amount: 0,
      narration: `Settlement of payable - ${params.payout_code}`,
    },
  ];
  if (clawback > 0) {
    lines.push({
      account_code: ACCOUNT_CODES.RECEIVABLE_PARTNER,
      party_type: 'partner',
      party_id: params.partner_id,
      debit_amount: 0,
      credit_amount: clawback,
      narration: `Clawback recovery deducted - ${params.payout_code}`,
    });
  }
  if (tds > 0) {
    lines.push({
      account_code: ACCOUNT_CODES.TDS_PAYABLE,
      party_type: 'company',
      party_id: null,
      debit_amount: 0,
      credit_amount: tds,
      narration: `TDS deducted on partner payout - ${params.payout_code}`,
    });
  }
  if (netCash > 0) {
    lines.push({
      account_code: ACCOUNT_CODES.BANK,
      party_type: 'company',
      party_id: null,
      debit_amount: 0,
      credit_amount: netCash,
      narration: `Paid to ${params.partner_name} (net of clawback & TDS) - ${params.payout_code}`,
    });
  }

  assertBalancedJournal(lines);
  return lines;
}

/** Flow 4: Quarterly True-Up (component-level debits summing to exact net partner payable delta) */
export function buildQuarterlyTrueUpJournal(params: {
  partner_id: number;
  partner_name: string;
  period_label: string;
  base_true_up_delta: number;
  slab_bonus_amount: number;
  campaign_bonus_amount: number;
}): JournalLineInput[] {
  const baseDelta = roundCurrency(params.base_true_up_delta);
  const slabBonus = roundCurrency(params.slab_bonus_amount);
  const campaignBonus = roundCurrency(params.campaign_bonus_amount);
  const totalDelta = roundCurrency(baseDelta + slabBonus + campaignBonus);

  if (totalDelta === 0) {
    return [];
  }

  const lines: JournalLineInput[] = [];
  if (baseDelta > 0) {
    lines.push({
      account_code: ACCOUNT_CODES.PARTNER_COMMISSION_TRUE_UP,
      party_type: 'company',
      party_id: null,
      debit_amount: baseDelta,
      credit_amount: 0,
      narration: `${params.period_label} base slab true-up delta`,
    });
  } else if (baseDelta < 0) {
    lines.push({
      account_code: ACCOUNT_CODES.PARTNER_COMMISSION_TRUE_UP,
      party_type: 'company',
      party_id: null,
      debit_amount: 0,
      credit_amount: Math.abs(baseDelta),
      narration: `${params.period_label} negative base slab adjustment`,
    });
  }

  if (slabBonus > 0) {
    lines.push({
      account_code: ACCOUNT_CODES.PARTNER_COMMISSION_BONUSES,
      party_type: 'company',
      party_id: null,
      debit_amount: slabBonus,
      credit_amount: 0,
      narration: `${params.period_label} slab bonus`,
    });
  }
  if (campaignBonus > 0) {
    lines.push({
      account_code: ACCOUNT_CODES.PARTNER_COMMISSION_BONUSES,
      party_type: 'company',
      party_id: null,
      debit_amount: campaignBonus,
      credit_amount: 0,
      narration: `${params.period_label} campaign bonus`,
    });
  }

  if (totalDelta > 0) {
    lines.push({
      account_code: ACCOUNT_CODES.PAYABLE_PARTNER,
      party_type: 'partner',
      party_id: params.partner_id,
      debit_amount: 0,
      credit_amount: totalDelta,
      narration: `${params.period_label} true-up payable - ${params.partner_name}`,
    });
  } else {
    lines.push({
      account_code: ACCOUNT_CODES.RECEIVABLE_PARTNER,
      party_type: 'partner',
      party_id: params.partner_id,
      debit_amount: Math.abs(totalDelta),
      credit_amount: 0,
      narration: `${params.period_label} negative true-up recovery - ${params.partner_name}`,
    });
  }

  assertBalancedJournal(lines);
  return lines;
}

/** Flow 5: Clawback (Case A: unpaid → reverse payable; Case B: paid → create partner receivable) */
export function buildClawbackJournal(params: {
  partner_id: number;
  partner_name: string;
  booking_code: string;
  amount: number;
  already_paid: boolean;
  expense_account_code?: string;
}): JournalLineInput[] {
  const amt = roundCurrency(params.amount);
  if (amt <= 0) {
    throw new Error('Clawback amount must be greater than zero.');
  }
  const expenseCode = params.expense_account_code ?? ACCOUNT_CODES.PARTNER_COMMISSION_EXPENSE;
  const lines: JournalLineInput[] = params.already_paid
    ? [
        {
          account_code: ACCOUNT_CODES.RECEIVABLE_PARTNER,
          party_type: 'partner',
          party_id: params.partner_id,
          debit_amount: amt,
          credit_amount: 0,
          narration: `Clawback receivable - ${params.partner_name} (${params.booking_code})`,
        },
        {
          account_code: ACCOUNT_CODES.PARTNER_COMMISSION_RECOVERY,
          party_type: 'company',
          party_id: null,
          debit_amount: 0,
          credit_amount: amt,
          narration: `Recovery - ${params.booking_code} cancelled`,
        },
      ]
    : [
        {
          account_code: ACCOUNT_CODES.PAYABLE_PARTNER,
          party_type: 'partner',
          party_id: params.partner_id,
          debit_amount: amt,
          credit_amount: 0,
          narration: `Reverse payable - ${params.booking_code} cancelled`,
        },
        {
          account_code: expenseCode,
          party_type: 'company',
          party_id: null,
          debit_amount: 0,
          credit_amount: amt,
          narration: `Reverse expense - ${params.booking_code} cancelled`,
        },
      ];

  assertBalancedJournal(lines);
  return lines;
}

/**
 * Computes proportional clawback for full cancellations or partial refunds.
 * Preserves full floating-point ratio before rounding the currency output to paise.
 */
export function calculateProportionalClawback(params: {
  original_commission_amount: number;
  original_booking_amount: number;
  refund_amount: number;
  already_recovered_amount?: number;
}): {
  refund_ratio: number;
  clawback_amount: number;
} {
  const commission = roundCurrency(params.original_commission_amount);
  const bookingAmt = roundCurrency(params.original_booking_amount);
  const refundAmt = roundCurrency(params.refund_amount);
  const alreadyRecovered = roundCurrency(Math.max(0, params.already_recovered_amount ?? 0));

  if (commission <= 0) {
    throw new Error('Original commission amount must be > 0.');
  }
  if (bookingAmt <= 0) {
    throw new Error('Original booking amount must be > 0.');
  }
  if (refundAmt <= 0) {
    throw new Error('Refund amount must be > 0.');
  }
  if (refundAmt > bookingAmt) {
    throw new Error('Refund amount cannot exceed original booking amount.');
  }

  const ratio = Math.min(1, Math.round((refundAmt / bookingAmt) * 1_000_000) / 1_000_000);
  const rawClawback =
    refundAmt === bookingAmt
      ? commission
      : roundCurrency((commission * refundAmt) / bookingAmt);
  const maxRemaining = roundCurrency(Math.max(0, commission - alreadyRecovered));
  const clawbackAmount = roundCurrency(Math.min(rawClawback, maxRemaining));

  return { refund_ratio: ratio, clawback_amount: clawbackAmount };
}

export interface OpenClawbackForAllocation {
  id: number;
  outstanding_amount: number;
  created_at: string;
}

export interface ClawbackAllocationPlanItem {
  clawback_id: number;
  applied_amount: number;
  remaining_after: number;
  next_status: 'applied_to_payout' | 'partially_recovered';
}

/**
 * Deterministic FIFO allocator for clawback deductions against a payout's gross payable.
 * Ensures deduction never exceeds available payable or a clawback's outstanding balance.
 */
export function allocateClawbacksForPayout(params: {
  total_payable: number;
  open_clawbacks: readonly OpenClawbackForAllocation[];
}): {
  total_deducted: number;
  allocations: ClawbackAllocationPlanItem[];
} {
  let remainingPayable = roundCurrency(Math.max(0, params.total_payable));
  const sorted = [...params.open_clawbacks]
    .filter((cb) => roundCurrency(cb.outstanding_amount) > 0)
    .sort((a, b) => {
      const tDiff = a.created_at.localeCompare(b.created_at);
      return tDiff !== 0 ? tDiff : a.id - b.id;
    });

  const allocations: ClawbackAllocationPlanItem[] = [];
  let totalDeducted = 0;

  for (const cb of sorted) {
    if (remainingPayable <= 0) break;
    const outstanding = roundCurrency(cb.outstanding_amount);
    const applied = roundCurrency(Math.min(remainingPayable, outstanding));
    if (applied <= 0) continue;
    const remainingAfter = roundCurrency(outstanding - applied);
    allocations.push({
      clawback_id: cb.id,
      applied_amount: applied,
      remaining_after: remainingAfter,
      next_status: remainingAfter === 0 ? 'applied_to_payout' : 'partially_recovered',
    });
    totalDeducted = roundCurrency(totalDeducted + applied);
    remainingPayable = roundCurrency(remainingPayable - applied);
  }

  return { total_deducted: totalDeducted, allocations };
}

export interface QuarterlyTrueUpSchedule {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  period_label: string;
  timezone: string;
  grace_window_days: number;
  quarter_start_date: string;
  quarter_end_date: string;
  grace_period_end_date: string;
  grace_period_ends_at: string;
  scheduled_run_at: string;
  run_idempotency_key_prefix: string;
}

export type QuarterBookingClassification =
  | 'eligible'
  | 'different_quarter'
  | 'ineligible_status'
  | 'ineligible_unconfirmed'
  | 'late_post_finalization';

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function formatDateInTimeZone(isoTimestamp: string, timeZone: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) {
    throw new Error(`Invalid timestamp: ${isoTimestamp}`);
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error(`Failed to format date in timezone ${timeZone}`);
  }
  return `${year}-${month}-${day}`;
}

function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - utcMs;
}

function localDateTimeToUtcIso(
  isoDate: string,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timeZone: string,
): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const naiveUtcMs = Date.UTC(y!, m! - 1, d!, hour, minute, second, ms);
  // Two-pass offset resolution handles DST transitions accurately.
  const firstOffset = getTimeZoneOffsetMs(naiveUtcMs, timeZone);
  const firstPass = naiveUtcMs - firstOffset;
  const secondOffset = getTimeZoneOffsetMs(firstPass, timeZone);
  return new Date(naiveUtcMs - secondOffset).toISOString();
}

/**
 * Single source of truth for quarterly true-up boundaries and grace period.
 * The finalized true-up runs ONLY AFTER the grace period closes (e.g. Q4 2026
 * ends 2026-12-31, grace window runs 2027-01-01..2027-01-05, scheduled run is
 * 2027-01-06 00:01 in the configured timezone, default Asia/Kolkata).
 */
export function getQuarterSchedule(params: {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  grace_window_days?: number;
  timezone?: string;
}): QuarterlyTrueUpSchedule {
  const graceDays = params.grace_window_days ?? 5;
  if (!Number.isInteger(graceDays) || graceDays < 0 || graceDays > 30) {
    throw new Error('grace_window_days must be an integer between 0 and 30.');
  }
  const timezone = params.timezone ?? 'Asia/Kolkata';
  const quarterBounds: Record<1 | 2 | 3 | 4, { start: string; end: string }> = {
    1: { start: `${params.year}-01-01`, end: `${params.year}-03-31` },
    2: { start: `${params.year}-04-01`, end: `${params.year}-06-30` },
    3: { start: `${params.year}-07-01`, end: `${params.year}-09-30` },
    4: { start: `${params.year}-10-01`, end: `${params.year}-12-31` },
  };
  const { start, end } = quarterBounds[params.quarter];
  const graceEndDate = addDaysToIsoDate(end, graceDays);
  const runDate = addDaysToIsoDate(graceEndDate, 1);

  return {
    year: params.year,
    quarter: params.quarter,
    period_label: `Q${params.quarter} ${params.year}`,
    timezone,
    grace_window_days: graceDays,
    quarter_start_date: start,
    quarter_end_date: end,
    grace_period_end_date: graceEndDate,
    grace_period_ends_at: localDateTimeToUtcIso(graceEndDate, 23, 59, 59, 999, timezone),
    scheduled_run_at: localDateTimeToUtcIso(runDate, 0, 1, 0, 0, timezone),
    run_idempotency_key_prefix: `qtu:${params.year}:Q${params.quarter}`,
  };
}

/** Rejects finalized quarterly true-up runs before the grace window closes. */
export function canRunQuarterlyTrueUp(
  schedule: QuarterlyTrueUpSchedule,
  nowIso: string = new Date().toISOString(),
): { allowed: boolean; reason?: string } {
  const nowMs = new Date(nowIso).getTime();
  const graceEndMs = new Date(schedule.grace_period_ends_at).getTime();
  if (Number.isNaN(nowMs)) {
    return { allowed: false, reason: 'Invalid execution timestamp.' };
  }
  if (nowMs <= graceEndMs) {
    return {
      allowed: false,
      reason: `Cannot finalize ${schedule.period_label} true-up before grace window closes (${schedule.grace_period_end_date} 23:59:59 ${schedule.timezone}). Earliest run: ${schedule.scheduled_run_at}.`,
    };
  }
  return { allowed: true };
}

/**
 * Classifies a booking against a quarterly schedule using booking_date for quarter
 * assignment and confirmed_at against the grace window cutoff.
 * Post-grace confirmations are flagged as 'late_post_finalization' so they never
 * silently mutate an already-finalized true-up.
 */
export function classifyBookingForQuarter(params: {
  booking_date: string;
  confirmed_at: string | null;
  status: string;
  schedule: QuarterlyTrueUpSchedule;
}): QuarterBookingClassification {
  const bookingLocalDate = params.booking_date.includes('T')
    ? formatDateInTimeZone(params.booking_date, params.schedule.timezone)
    : params.booking_date.slice(0, 10);

  if (
    bookingLocalDate < params.schedule.quarter_start_date ||
    bookingLocalDate > params.schedule.quarter_end_date
  ) {
    return 'different_quarter';
  }
  if (params.status !== 'confirmed') {
    return 'ineligible_status';
  }
  if (!params.confirmed_at) {
    return 'ineligible_unconfirmed';
  }
  const confirmedLocalDate = formatDateInTimeZone(params.confirmed_at, params.schedule.timezone);
  if (confirmedLocalDate > params.schedule.grace_period_end_date) {
    return 'late_post_finalization';
  }
  return 'eligible';
}

/** Flow 6: Builder Commission Reversal (refund cash if received, else clear receivable) */
export function buildBuilderReversalJournal(params: {
  builder_id: number;
  builder_name: string;
  booking_code: string;
  amount: number;
  cash_already_received: boolean;
}): JournalLineInput[] {
  const amt = roundCurrency(params.amount);
  const lines: JournalLineInput[] = [
    {
      account_code: ACCOUNT_CODES.COMMISSION_INCOME_BUILDER,
      party_type: 'company',
      party_id: null,
      debit_amount: amt,
      credit_amount: 0,
      narration: `Reverse income - ${params.booking_code} cancelled`,
    },
    params.cash_already_received
      ? {
          account_code: ACCOUNT_CODES.BANK,
          party_type: 'company',
          party_id: null,
          debit_amount: 0,
          credit_amount: amt,
          narration: `Refund to ${params.builder_name} - ${params.booking_code}`,
        }
      : {
          account_code: ACCOUNT_CODES.RECEIVABLE_BUILDER,
          party_type: 'builder',
          party_id: params.builder_id,
          debit_amount: 0,
          credit_amount: amt,
          narration: `Reverse unpaid receivable - ${params.booking_code}`,
        },
  ];
  assertBalancedJournal(lines);
  return lines;
}

/** Creates an immutable reversal journal swapping debit and credit on every original line */
export function buildReversalJournal(
  originalLines: readonly Pick<
    LedgerEntryRecord,
    'account_code' | 'party_type' | 'party_id' | 'debit_amount' | 'credit_amount' | 'narration'
  >[],
  reason: string,
): JournalLineInput[] {
  const reversed = originalLines.map((line) => ({
    account_code: line.account_code,
    party_type: line.party_type,
    party_id: line.party_id,
    debit_amount: line.credit_amount,
    credit_amount: line.debit_amount,
    narration: `REVERSAL (${reason}): ${line.narration}`,
  }));
  assertBalancedJournal(reversed);
  return reversed;
}

export interface TrialBalanceRow {
  account_code: string;
  account_name: string;
  account_type: AccountType;
  debit: number;
  credit: number;
  net_balance: number;
  balance_type: 'Dr' | 'Cr' | 'Nil';
}

export function computeTrialBalance(params: {
  accounts: readonly ChartOfAccountRecord[];
  transactions: readonly AccountingTransactionRecord[];
  entries: readonly LedgerEntryRecord[];
  as_of?: string;
}): {
  rows: TrialBalanceRow[];
  total_debits: number;
  total_credits: number;
  balanced: boolean;
} {
  const validTxnIds = new Set(
    params.transactions
      .filter((t) => t.status === 'posted' && (!params.as_of || t.transaction_date <= params.as_of))
      .map((t) => t.id),
  );

  const totals = new Map<string, { dr: number; cr: number }>();
  for (const e of params.entries) {
    if (!validTxnIds.has(e.transaction_id)) continue;
    const prev = totals.get(e.account_code) ?? { dr: 0, cr: 0 };
    totals.set(e.account_code, {
      dr: roundCurrency(prev.dr + e.debit_amount),
      cr: roundCurrency(prev.cr + e.credit_amount),
    });
  }

  let totalDebits = 0;
  let totalCredits = 0;
  const rows: TrialBalanceRow[] = [];

  for (const acc of params.accounts) {
    const t = totals.get(acc.account_code);
    if (!t || (t.dr === 0 && t.cr === 0)) continue;
    const diff = roundCurrency(t.dr - t.cr);
    totalDebits = roundCurrency(totalDebits + t.dr);
    totalCredits = roundCurrency(totalCredits + t.cr);
    rows.push({
      account_code: acc.account_code,
      account_name: acc.account_name,
      account_type: acc.account_type,
      debit: t.dr,
      credit: t.cr,
      net_balance: Math.abs(diff),
      balance_type: diff > 0 ? 'Dr' : diff < 0 ? 'Cr' : 'Nil',
    });
  }

  return {
    rows,
    total_debits: totalDebits,
    total_credits: totalCredits,
    balanced: totalDebits === totalCredits,
  };
}

export function computeProfitAndLoss(params: {
  accounts: readonly ChartOfAccountRecord[];
  transactions: readonly AccountingTransactionRecord[];
  entries: readonly LedgerEntryRecord[];
  from?: string;
  to?: string;
}): {
  income_items: Array<{ account_code: string; account_name: string; amount: number }>;
  expense_items: Array<{ account_code: string; account_name: string; amount: number }>;
  total_income: number;
  total_expenses: number;
  net_profit: number;
} {
  const validTxnIds = new Set(
    params.transactions
      .filter((t) => {
        if (t.status !== 'posted') return false;
        if (params.from && t.transaction_date < params.from) return false;
        if (params.to && t.transaction_date > params.to) return false;
        return true;
      })
      .map((t) => t.id),
  );

  const byAccount = new Map<string, { dr: number; cr: number }>();
  for (const e of params.entries) {
    if (!validTxnIds.has(e.transaction_id)) continue;
    const prev = byAccount.get(e.account_code) ?? { dr: 0, cr: 0 };
    byAccount.set(e.account_code, {
      dr: roundCurrency(prev.dr + e.debit_amount),
      cr: roundCurrency(prev.cr + e.credit_amount),
    });
  }

  const incomeItems: Array<{ account_code: string; account_name: string; amount: number }> = [];
  const expenseItems: Array<{ account_code: string; account_name: string; amount: number }> = [];
  let totalIncome = 0;
  let totalExpenses = 0;

  for (const acc of params.accounts) {
    const t = byAccount.get(acc.account_code);
    if (!t) continue;
    if (acc.account_type === 'income') {
      const amount = roundCurrency(t.cr - t.dr);
      if (amount !== 0) {
        incomeItems.push({ account_code: acc.account_code, account_name: acc.account_name, amount });
        totalIncome = roundCurrency(totalIncome + amount);
      }
    } else if (acc.account_type === 'expense') {
      const amount = roundCurrency(t.dr - t.cr);
      if (amount !== 0) {
        expenseItems.push({ account_code: acc.account_code, account_name: acc.account_name, amount });
        totalExpenses = roundCurrency(totalExpenses + amount);
      }
    }
  }

  return {
    income_items: incomeItems,
    expense_items: expenseItems,
    total_income: totalIncome,
    total_expenses: totalExpenses,
    net_profit: roundCurrency(totalIncome - totalExpenses),
  };
}

export function computeBalanceSheet(params: {
  accounts: readonly ChartOfAccountRecord[];
  transactions: readonly AccountingTransactionRecord[];
  entries: readonly LedgerEntryRecord[];
  as_of?: string;
}): {
  assets: Array<{ account_code: string; account_name: string; amount: number }>;
  liabilities: Array<{ account_code: string; account_name: string; amount: number }>;
  equity: Array<{ account_code: string; account_name: string; amount: number }>;
  total_assets: number;
  total_liabilities: number;
  total_equity: number;
  total_liabilities_and_equity: number;
  balanced: boolean;
} {
  const validTxnIds = new Set(
    params.transactions
      .filter((t) => t.status === 'posted' && (!params.as_of || t.transaction_date <= params.as_of))
      .map((t) => t.id),
  );

  const byAccount = new Map<string, { dr: number; cr: number }>();
  for (const e of params.entries) {
    if (!validTxnIds.has(e.transaction_id)) continue;
    const prev = byAccount.get(e.account_code) ?? { dr: 0, cr: 0 };
    byAccount.set(e.account_code, {
      dr: roundCurrency(prev.dr + e.debit_amount),
      cr: roundCurrency(prev.cr + e.credit_amount),
    });
  }

  const assets: Array<{ account_code: string; account_name: string; amount: number }> = [];
  const liabilities: Array<{ account_code: string; account_name: string; amount: number }> = [];
  const equity: Array<{ account_code: string; account_name: string; amount: number }> = [];
  let totalAssets = 0;
  let totalLiabilities = 0;
  let totalEquity = 0;

  for (const acc of params.accounts) {
    const t = byAccount.get(acc.account_code);
    if (!t) continue;
    if (acc.account_type === 'asset') {
      const amount = roundCurrency(t.dr - t.cr);
      if (amount !== 0) {
        assets.push({ account_code: acc.account_code, account_name: acc.account_name, amount });
        totalAssets = roundCurrency(totalAssets + amount);
      }
    } else if (acc.account_type === 'liability') {
      const amount = roundCurrency(t.cr - t.dr);
      if (amount !== 0) {
        liabilities.push({ account_code: acc.account_code, account_name: acc.account_name, amount });
        totalLiabilities = roundCurrency(totalLiabilities + amount);
      }
    } else if (acc.account_type === 'equity') {
      const amount = roundCurrency(t.cr - t.dr);
      if (amount !== 0) {
        equity.push({ account_code: acc.account_code, account_name: acc.account_name, amount });
        totalEquity = roundCurrency(totalEquity + amount);
      }
    }
  }

  // Include current-period Net Profit / (Loss) inside Retained Earnings so Assets = Liabilities + Equity
  const pnl = computeProfitAndLoss({
    accounts: params.accounts,
    transactions: params.transactions,
    entries: params.entries,
    to: params.as_of,
  });
  if (pnl.net_profit !== 0) {
    equity.push({
      account_code: ACCOUNT_CODES.RETAINED_EARNINGS,
      account_name: 'Current Period Net Profit / (Loss)',
      amount: pnl.net_profit,
    });
    totalEquity = roundCurrency(totalEquity + pnl.net_profit);
  }

  const totalLiabilitiesAndEquity = roundCurrency(totalLiabilities + totalEquity);
  return {
    assets,
    liabilities,
    equity,
    total_assets: totalAssets,
    total_liabilities: totalLiabilities,
    total_equity: totalEquity,
    total_liabilities_and_equity: totalLiabilitiesAndEquity,
    balanced: totalAssets === totalLiabilitiesAndEquity,
  };
}

export interface PartyLedgerLine {
  transaction_id: number;
  transaction_code: string;
  transaction_date: string;
  description: string;
  reference_type: TransactionReferenceType;
  debit: number;
  credit: number;
  running_balance: number;
}

export function computePartyLedger(params: {
  account_code: string;
  party_type: PartyType;
  party_id: number;
  normal_side: 'debit' | 'credit';
  transactions: readonly AccountingTransactionRecord[];
  entries: readonly LedgerEntryRecord[];
}): {
  lines: PartyLedgerLine[];
  closing_balance: number;
  balance_type: 'Dr' | 'Cr' | 'Nil';
} {
  const txnMap = new Map(
    params.transactions.filter((t) => t.status === 'posted').map((t) => [t.id, t]),
  );

  const matched = params.entries
    .filter(
      (e) =>
        e.account_code === params.account_code &&
        e.party_type === params.party_type &&
        e.party_id === params.party_id &&
        txnMap.has(e.transaction_id),
    )
    .sort((a, b) => {
      const txnA = txnMap.get(a.transaction_id)!;
      const txnB = txnMap.get(b.transaction_id)!;
      const dDiff = txnA.transaction_date.localeCompare(txnB.transaction_date);
      return dDiff !== 0 ? dDiff : a.id - b.id;
    });

  let running = 0;
  const lines: PartyLedgerLine[] = matched.map((e) => {
    const txn = txnMap.get(e.transaction_id)!;
    const delta =
      params.normal_side === 'credit'
        ? e.credit_amount - e.debit_amount
        : e.debit_amount - e.credit_amount;
    running = roundCurrency(running + delta);
    return {
      transaction_id: txn.id,
      transaction_code: txn.transaction_code,
      transaction_date: txn.transaction_date,
      description: txn.description,
      reference_type: txn.reference_type,
      debit: e.debit_amount,
      credit: e.credit_amount,
      running_balance: running,
    };
  });

  const balanceType =
    running === 0
      ? 'Nil'
      : params.normal_side === 'credit'
        ? running > 0
          ? 'Cr'
          : 'Dr'
        : running > 0
          ? 'Dr'
          : 'Cr';

  return {
    lines,
    closing_balance: Math.abs(running),
    balance_type: balanceType,
  };
}

export interface ReconciliationDiscrepancy {
  check_name: string;
  control_total: number;
  subledger_total: number;
  difference: number;
}

/** Alert-only reconciliation check (never auto-adjusts ledger records) */
export function runReconciliationCheck(params: {
  transactions: readonly AccountingTransactionRecord[];
  entries: readonly LedgerEntryRecord[];
  expected_partner_payable_subledger: number;
  expected_builder_receivable_subledger: number;
  expected_partner_receivable_subledger?: number;
}): {
  ok: boolean;
  discrepancies: ReconciliationDiscrepancy[];
} {
  const postedIds = new Set(
    params.transactions.filter((t) => t.status === 'posted').map((t) => t.id),
  );
  const discrepancies: ReconciliationDiscrepancy[] = [];

  // Check 1: Every posted transaction has >= 2 lines and balanced Dr = Cr
  for (const txnId of postedIds) {
    const lines = params.entries.filter((e) => e.transaction_id === txnId);
    if (lines.length < 2) {
      discrepancies.push({
        check_name: `Transaction #${txnId} minimum line count`,
        control_total: lines.length,
        subledger_total: 2,
        difference: lines.length - 2,
      });
    }
    const dr = roundCurrency(lines.reduce((s, l) => s + l.debit_amount, 0));
    const cr = roundCurrency(lines.reduce((s, l) => s + l.credit_amount, 0));
    if (dr !== cr) {
      discrepancies.push({
        check_name: `Transaction #${txnId} Dr/Cr balance`,
        control_total: dr,
        subledger_total: cr,
        difference: roundCurrency(dr - cr),
      });
    }
  }

  // Check 2: Control account 2001 (Payable to Partner) vs sub-ledger sum
  const partnerPayableControl = roundCurrency(
    params.entries
      .filter((e) => postedIds.has(e.transaction_id) && e.account_code === ACCOUNT_CODES.PAYABLE_PARTNER)
      .reduce((s, e) => s + (e.credit_amount - e.debit_amount), 0),
  );
  if (partnerPayableControl !== roundCurrency(params.expected_partner_payable_subledger)) {
    discrepancies.push({
      check_name: 'Payable to Partner (2001) vs Sub-ledger',
      control_total: partnerPayableControl,
      subledger_total: roundCurrency(params.expected_partner_payable_subledger),
      difference: roundCurrency(partnerPayableControl - params.expected_partner_payable_subledger),
    });
  }

  // Check 3: Control account 1010 (Receivable from Builder) vs sub-ledger sum
  const builderRecvControl = roundCurrency(
    params.entries
      .filter((e) => postedIds.has(e.transaction_id) && e.account_code === ACCOUNT_CODES.RECEIVABLE_BUILDER)
      .reduce((s, e) => s + (e.debit_amount - e.credit_amount), 0),
  );
  if (builderRecvControl !== roundCurrency(params.expected_builder_receivable_subledger)) {
    discrepancies.push({
      check_name: 'Receivable from Builder (1010) vs Sub-ledger',
      control_total: builderRecvControl,
      subledger_total: roundCurrency(params.expected_builder_receivable_subledger),
      difference: roundCurrency(builderRecvControl - params.expected_builder_receivable_subledger),
    });
  }

  // Check 4: Control account 1020 (Receivable from Partner / Clawbacks) vs outstanding clawbacks
  if (params.expected_partner_receivable_subledger !== undefined) {
    const partnerRecvControl = roundCurrency(
      params.entries
        .filter((e) => postedIds.has(e.transaction_id) && e.account_code === ACCOUNT_CODES.RECEIVABLE_PARTNER)
        .reduce((s, e) => s + (e.debit_amount - e.credit_amount), 0),
    );
    const expectedRecv = roundCurrency(params.expected_partner_receivable_subledger);
    if (partnerRecvControl !== expectedRecv) {
      discrepancies.push({
        check_name: 'Receivable from Partner (1020) vs Clawback Sub-ledger',
        control_total: partnerRecvControl,
        subledger_total: expectedRecv,
        difference: roundCurrency(partnerRecvControl - expectedRecv),
      });
    }
  }

  return { ok: discrepancies.length === 0, discrepancies };
}
