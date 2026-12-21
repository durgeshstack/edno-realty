import {
  ACCOUNT_CODES,
  SEED_CHART_OF_ACCOUNTS,
  buildBuilderReceiptJournal,
  buildBuilderReceivableJournal,
  buildPartnerAdvanceJournal,
  buildQuarterlyTrueUpJournal,
  getQuarterSchedule,
  type AccountingTransactionRecord,
  type JournalLineInput,
  type LedgerEntryRecord,
} from '@real-estate/shared';
import type { FinanceSeedBundle } from '../../types';

export const FINANCE_PARTNERS = [
  { id: 10, name: 'Sharma Properties' },
  { id: 11, name: 'Royal Realty' },
];

export const FINANCE_BUILDERS = [
  { id: 1, name: 'ABC Developers' },
  { id: 2, name: 'XYZ Builders' },
];

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  })
    .format(value)
    .replace(/\.00$/, '');
}

export function formatISTDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}

export function buildInitialFinanceSeed(): FinanceSeedBundle {
  const transactions: AccountingTransactionRecord[] = [];
  const entries: LedgerEntryRecord[] = [];
  let entrySeq = 1;

  const pushTxn = (
    id: number,
    code: string,
    date: string,
    description: string,
    refType: AccountingTransactionRecord['reference_type'],
    refId: number | null,
    lines: JournalLineInput[],
    idempotencyKey?: string,
  ) => {
    transactions.push({
      id,
      transaction_code: code,
      transaction_date: date,
      description,
      reference_type: refType,
      reference_id: refId,
      is_reversal: false,
      reversal_of_transaction_id: null,
      reversal_reason: null,
      status: 'posted',
      idempotency_key: idempotencyKey ?? null,
      posted_by: 'System',
      posted_at: `${date}T10:00:00Z`,
      created_by: 'System',
      created_at: `${date}T10:00:00Z`,
    });
    for (const line of lines) {
      entries.push({
        id: entrySeq++,
        transaction_id: id,
        account_code: line.account_code,
        party_type: line.party_type,
        party_id: line.party_id,
        debit_amount: line.debit_amount,
        credit_amount: line.credit_amount,
        narration: line.narration,
        created_at: `${date}T10:00:00Z`,
      });
    }
  };

  const q3Schedule = getQuarterSchedule({
    year: 2026,
    quarter: 3,
    grace_window_days: 5,
    timezone: 'Asia/Kolkata',
  });

  // TXN 1: Opening Bank Capital (₹45,00,000)
  pushTxn(1, 'TXN-2026-00001', '2026-10-01', 'Opening capital balance', 'opening_capital', null, [
    {
      account_code: ACCOUNT_CODES.BANK,
      party_type: 'company',
      party_id: null,
      debit_amount: 4500000,
      credit_amount: 0,
      narration: 'Opening bank balance',
    },
    {
      account_code: ACCOUNT_CODES.CAPITAL_ACCOUNT,
      party_type: 'company',
      party_id: null,
      debit_amount: 0,
      credit_amount: 4500000,
      narration: 'Owner capital contribution',
    },
  ]);

  // TXN 2: Finalized Q3 2026 True-Up for Sharma Properties (+₹1,20,000 = ₹45k base + ₹25k slab + ₹50k campaign)
  // Run on 2026-10-06 AFTER the 5-day grace window (2026-10-01..2026-10-05) closed!
  // Festive Bonus (₹50,000) is included ONCE inside the ₹1,20,000 journal entry.
  pushTxn(
    2,
    'TXN-2026-00002',
    '2026-10-06',
    'Q3 2026 True-Up - Sharma Properties',
    'quarterly_true_up',
    20,
    buildQuarterlyTrueUpJournal({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      period_label: q3Schedule.period_label,
      base_true_up_delta: 45000,
      slab_bonus_amount: 25000,
      campaign_bonus_amount: 50000,
    }),
    `txn:${q3Schedule.run_idempotency_key_prefix}:partner:10:rule:1`,
  );

  // TXN 3: Booking BOOK-2026-0001 confirmed -> Partner advance ₹10,000 (immediately payable!)
  pushTxn(
    3,
    'TXN-2026-00003',
    '2026-12-14',
    'Partner commission advance - BOOK-2026-0001',
    'partner_commission',
    1,
    buildPartnerAdvanceJournal({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      booking_code: 'BOOK-2026-0001',
      amount: 10000,
    }),
  );

  // TXN 4: Builder commission receivable - BOOK-2026-0001 (₹1,78,000)
  pushTxn(
    4,
    'TXN-2026-00004',
    '2026-12-14',
    'Builder commission receivable - BOOK-2026-0001',
    'builder_commission',
    50,
    buildBuilderReceivableJournal({
      builder_id: 1,
      builder_name: 'ABC Developers',
      booking_code: 'BOOK-2026-0001',
      amount: 178000,
    }),
  );

  // TXN 5: Builder commission received (with 2% TDS = ₹3,560, Bank = ₹1,74,440)
  pushTxn(
    5,
    'TXN-2026-00005',
    '2026-12-18',
    'Builder commission receipt - ABC Developers - BOOK-2026-0001',
    'builder_commission',
    50,
    buildBuilderReceiptJournal({
      builder_id: 1,
      builder_name: 'ABC Developers',
      booking_code: 'BOOK-2026-0001',
      gross_settled: 178000,
      tds_deducted: 3560,
    }),
  );

  // TXN 6: Booking BOOK-2026-0003 confirmed -> Partner advance ₹64,000 (immediately payable, builder NOT paid yet!)
  pushTxn(
    6,
    'TXN-2026-00006',
    '2026-12-15',
    'Partner commission advance - BOOK-2026-0003',
    'partner_commission',
    2,
    buildPartnerAdvanceJournal({
      partner_id: 11,
      partner_name: 'Royal Realty',
      booking_code: 'BOOK-2026-0003',
      amount: 64000,
    }),
  );

  // TXN 7: Builder commission receivable - BOOK-2026-0003 (₹2,56,000 — still pending!)
  pushTxn(
    7,
    'TXN-2026-00007',
    '2026-12-15',
    'Builder commission receivable - BOOK-2026-0003',
    'builder_commission',
    51,
    buildBuilderReceivableJournal({
      builder_id: 1,
      builder_name: 'ABC Developers',
      booking_code: 'BOOK-2026-0003',
      amount: 256000,
    }),
  );

  return {
    accounts: SEED_CHART_OF_ACCOUNTS,
    transactions,
    entries,
    partnerCommissions: [
      {
        id: 1,
        partner_id: 10,
        partner_name: 'Sharma Properties',
        booking_id: 100,
        booking_code: 'BOOK-2026-0001',
        project_name: 'Green Valley Residency',
        entry_kind: 'advance',
        base_amount: 1000000,
        rate_percent: 1.0,
        total_amount: 10000,
        allocated_amount: 0,
        paid_amount: 0,
        reversed_amount: 0,
        status: 'payable',
        transaction_id: 3,
        created_at: '2026-12-14T10:00:00Z',
        paid_at: null,
      },
      {
        id: 2,
        partner_id: 11,
        partner_name: 'Royal Realty',
        booking_id: 102,
        booking_code: 'BOOK-2026-0003',
        project_name: 'Green Valley Residency',
        entry_kind: 'advance',
        base_amount: 6400000,
        rate_percent: 1.0,
        total_amount: 64000,
        allocated_amount: 0,
        paid_amount: 0,
        reversed_amount: 0,
        status: 'payable',
        transaction_id: 6,
        created_at: '2026-12-15T10:00:00Z',
        paid_at: null,
      },
    ],
    quarterlyTrueUps: [
      {
        id: 20,
        partner_id: 10,
        partner_name: 'Sharma Properties',
        commission_rule_id: 1,
        period_year: 2026,
        period_quarter: 3,
        period_label: q3Schedule.period_label,
        quarter_start_date: q3Schedule.quarter_start_date,
        quarter_end_date: q3Schedule.quarter_end_date,
        grace_window_days: q3Schedule.grace_window_days,
        grace_period_end_date: q3Schedule.grace_period_end_date,
        timezone: q3Schedule.timezone,
        scheduled_run_at: q3Schedule.scheduled_run_at,
        finalized_at: '2026-10-06T00:01:00+05:30',
        included_booking_ids: [11, 12, 13, 14, 15, 16, 17, 18, 19],
        excluded_booking_ids: [],
        late_booking_ids: [],
        base_true_up_delta: 45000,
        slab_bonus_amount: 25000,
        campaign_bonus_amount: 50000,
        delta_amount: 120000,
        allocated_amount: 0,
        paid_amount: 0,
        status: 'calculated',
        transaction_id: 2,
        run_idempotency_key: `${q3Schedule.run_idempotency_key_prefix}:partner:10:rule:1`,
        paid_at: null,
      },
    ],
    builderCommissions: [
      {
        id: 50,
        builder_id: 1,
        builder_name: 'ABC Developers',
        project_name: 'Green Valley Residency',
        booking_id: 100,
        booking_code: 'BOOK-2026-0001',
        base_amount_snapshot: 4450000,
        builder_commission_percent: 4.0,
        expected_amount: 178000,
        received_amount: 178000,
        tds_deducted: 3560,
        received_date: '2026-12-18',
        payment_reference: 'NEFT-20261218-0001',
        status: 'received',
        receivable_transaction_id: 4,
        receipt_transaction_id: 5,
        reversal_transaction_id: null,
      },
      {
        id: 51,
        builder_id: 1,
        builder_name: 'ABC Developers',
        project_name: 'Green Valley Residency',
        booking_id: 102,
        booking_code: 'BOOK-2026-0003',
        base_amount_snapshot: 6400000,
        builder_commission_percent: 4.0,
        expected_amount: 256000,
        received_amount: 0,
        tds_deducted: 0,
        received_date: null,
        payment_reference: null,
        status: 'pending',
        receivable_transaction_id: 7,
        receipt_transaction_id: null,
        reversal_transaction_id: null,
      },
    ],
    payouts: [],
    payoutAllocations: [],
    payoutClawbackAllocations: [],
    clawbacks: [],
    settings: {
      min_payout_threshold: 1000,
      partner_tds_percent: 2,
      builder_tds_percent: 2,
      true_up_window_days: 5,
      timezone: 'Asia/Kolkata',
    },
  };
}
