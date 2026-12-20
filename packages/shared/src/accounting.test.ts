import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_CODES,
  SEED_CHART_OF_ACCOUNTS,
  allocateClawbacksForPayout,
  assertBalancedJournal,
  buildBuilderReceiptJournal,
  buildBuilderReceivableJournal,
  buildBuilderReversalJournal,
  buildClawbackJournal,
  buildPartnerAdvanceJournal,
  buildPartnerPayoutJournal,
  buildQuarterlyTrueUpJournal,
  buildReversalJournal,
  calculatePayoutBreakdown,
  calculateProportionalClawback,
  canRunQuarterlyTrueUp,
  classifyBookingForQuarter,
  computeBalanceSheet,
  computePartyLedger,
  computeProfitAndLoss,
  computeTrialBalance,
  getQuarterSchedule,
  runReconciliationCheck,
  type AccountingTransactionRecord,
  type LedgerEntryRecord,
} from './accounting.js';

describe('Double-entry journal builders & balance invariants', () => {
  it('builds balanced journals for all 6 accounting flows', () => {
    const f1a = buildPartnerAdvanceJournal({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      booking_code: 'BOOK-2026-0001',
      amount: 10000,
    });
    expect(assertBalancedJournal(f1a)).toEqual({ total_debit: 10000, total_credit: 10000 });

    const f1b = buildBuilderReceivableJournal({
      builder_id: 1,
      builder_name: 'ABC Developers',
      booking_code: 'BOOK-2026-0001',
      amount: 178000,
    });
    expect(assertBalancedJournal(f1b)).toEqual({ total_debit: 178000, total_credit: 178000 });

    const f2 = buildBuilderReceiptJournal({
      builder_id: 1,
      builder_name: 'ABC Developers',
      booking_code: 'BOOK-2026-0001',
      gross_settled: 178000,
      tds_deducted: 3560,
    });
    expect(assertBalancedJournal(f2)).toEqual({ total_debit: 178000, total_credit: 178000 });

    // Flow 3 with clawback + TDS on net payable (§6 Transaction 7: ₹80,000 - ₹55,625 = ₹24,375; TDS 2% = ₹487.50)
    const breakdown = calculatePayoutBreakdown({
      total_payable: 80000,
      pending_clawback: 55625,
      tds_percent: 2,
    });
    expect(breakdown.clawback_deduction).toBe(55625);
    expect(breakdown.tds_deduction).toBe(487.5);
    expect(breakdown.net_amount).toBe(23887.5);

    const f3 = buildPartnerPayoutJournal({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      payout_code: 'PAYOUT-2027-002',
      total_payable: breakdown.total_payable,
      clawback_deduction: breakdown.clawback_deduction,
      tds_deduction: breakdown.tds_deduction,
    });
    expect(assertBalancedJournal(f3)).toEqual({ total_debit: 80000, total_credit: 80000 });

    // Flow 4: Q4 True-Up (+₹45k base delta + ₹25k slab bonus + ₹50k campaign bonus = ₹1,20,000)
    const f4 = buildQuarterlyTrueUpJournal({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      period_label: 'Q4 2026',
      base_true_up_delta: 45000,
      slab_bonus_amount: 25000,
      campaign_bonus_amount: 50000,
    });
    expect(assertBalancedJournal(f4)).toEqual({ total_debit: 120000, total_credit: 120000 });

    // Flow 5 Case A & Case B
    const f5a = buildClawbackJournal({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      booking_code: 'BOOK-2026-0001',
      amount: 10000,
      already_paid: false,
    });
    expect(assertBalancedJournal(f5a)).toEqual({ total_debit: 10000, total_credit: 10000 });

    const f5b = buildClawbackJournal({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      booking_code: 'BOOK-2026-0001',
      amount: 55625,
      already_paid: true,
    });
    expect(assertBalancedJournal(f5b)).toEqual({ total_debit: 55625, total_credit: 55625 });

    // Flow 6: Builder Reversal
    const f6 = buildBuilderReversalJournal({
      builder_id: 1,
      builder_name: 'ABC Developers',
      booking_code: 'BOOK-2026-0001',
      amount: 178000,
      cash_already_received: true,
    });
    expect(assertBalancedJournal(f6)).toEqual({ total_debit: 178000, total_credit: 178000 });
  });

  it('clamps clawback deduction so net payout is never negative', () => {
    const breakdown = calculatePayoutBreakdown({
      total_payable: 20000,
      pending_clawback: 50000,
      tds_percent: 2,
    });
    expect(breakdown.clawback_deduction).toBe(20000);
    expect(breakdown.tds_deduction).toBe(0);
    expect(breakdown.net_amount).toBe(0);
  });

  it('rejects unbalanced journal entries and missing party_id on control accounts', () => {
    expect(() =>
      assertBalancedJournal([
        { account_code: ACCOUNT_CODES.BANK, party_type: 'company', party_id: null, debit_amount: 1000, credit_amount: 0, narration: 'Dr' },
        { account_code: ACCOUNT_CODES.CAPITAL_ACCOUNT, party_type: 'company', party_id: null, debit_amount: 0, credit_amount: 900, narration: 'Cr' },
      ]),
    ).toThrow(/unbalanced/i);

    expect(() =>
      assertBalancedJournal([
        { account_code: ACCOUNT_CODES.PARTNER_COMMISSION_EXPENSE, party_type: 'company', party_id: null, debit_amount: 1000, credit_amount: 0, narration: 'Dr' },
        { account_code: ACCOUNT_CODES.PAYABLE_PARTNER, party_type: 'partner', party_id: null, debit_amount: 0, credit_amount: 1000, narration: 'Missing party id' },
      ]),
    ).toThrow(/requires party_type='partner' and party_id/i);
  });

  it('creates balanced reversal journals swapping debit and credit', () => {
    const orig = buildPartnerAdvanceJournal({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      booking_code: 'BOOK-2026-0001',
      amount: 10000,
    });
    const rev = buildReversalJournal(orig, 'Duplicate booking');
    expect(rev[0]?.credit_amount).toBe(10000);
    expect(rev[1]?.debit_amount).toBe(10000);
    expect(assertBalancedJournal(rev)).toEqual({ total_debit: 10000, total_credit: 10000 });
  });
});

describe('Reports & Reconciliation', () => {
  it('computes balanced Trial Balance, Balance Sheet, P&L, Party Ledger, and detects discrepancies', () => {
    const transactions: AccountingTransactionRecord[] = [
      { id: 1, transaction_code: 'TXN-1', transaction_date: '2026-12-01', description: 'Advance', reference_type: 'partner_commission', reference_id: 1, is_reversal: false, reversal_of_transaction_id: null, reversal_reason: null, status: 'posted', created_by: 'System', created_at: '2026-12-01T10:00:00Z' },
      { id: 2, transaction_code: 'TXN-2', transaction_date: '2026-12-02', description: 'Builder recv', reference_type: 'builder_commission', reference_id: 1, is_reversal: false, reversal_of_transaction_id: null, reversal_reason: null, status: 'posted', created_by: 'System', created_at: '2026-12-02T10:00:00Z' },
    ];
    const entries: LedgerEntryRecord[] = [
      { id: 1, transaction_id: 1, account_code: '5001', party_type: 'company', party_id: null, debit_amount: 10000, credit_amount: 0, narration: 'exp', created_at: '' },
      { id: 2, transaction_id: 1, account_code: '2001', party_type: 'partner', party_id: 10, debit_amount: 0, credit_amount: 10000, narration: 'pay', created_at: '' },
      { id: 3, transaction_id: 2, account_code: '1010', party_type: 'builder', party_id: 1, debit_amount: 50000, credit_amount: 0, narration: 'recv', created_at: '' },
      { id: 4, transaction_id: 2, account_code: '4001', party_type: 'company', party_id: null, debit_amount: 0, credit_amount: 50000, narration: 'inc', created_at: '' },
    ];

    const tb = computeTrialBalance({ accounts: SEED_CHART_OF_ACCOUNTS, transactions, entries });
    expect(tb.balanced).toBe(true);
    expect(tb.total_debits).toBe(60000);

    const pnl = computeProfitAndLoss({ accounts: SEED_CHART_OF_ACCOUNTS, transactions, entries });
    expect(pnl.net_profit).toBe(40000);

    const bs = computeBalanceSheet({ accounts: SEED_CHART_OF_ACCOUNTS, transactions, entries });
    expect(bs.balanced).toBe(true);
    expect(bs.total_assets).toBe(50000);
    expect(bs.total_liabilities_and_equity).toBe(50000);

    const ledger = computePartyLedger({
      account_code: '2001',
      party_type: 'partner',
      party_id: 10,
      normal_side: 'credit',
      transactions,
      entries,
    });
    expect(ledger.closing_balance).toBe(10000);
    expect(ledger.balance_type).toBe('Cr');

    const okRecon = runReconciliationCheck({
      transactions,
      entries,
      expected_partner_payable_subledger: 10000,
      expected_builder_receivable_subledger: 50000,
    });
    expect(okRecon.ok).toBe(true);

    const badRecon = runReconciliationCheck({
      transactions,
      entries,
      expected_partner_payable_subledger: 9999,
      expected_builder_receivable_subledger: 50000,
    });
    expect(badRecon.ok).toBe(false);
    expect(badRecon.discrepancies).toHaveLength(1);

    // Detects partner receivable (1020) mismatch & < 2 line posted transaction
    const badRecvRecon = runReconciliationCheck({
      transactions,
      entries,
      expected_partner_payable_subledger: 10000,
      expected_builder_receivable_subledger: 50000,
      expected_partner_receivable_subledger: 500,
    });
    expect(badRecvRecon.ok).toBe(false);
    expect(badRecvRecon.discrepancies[0]?.check_name).toContain('1020');

    const singleLineRecon = runReconciliationCheck({
      transactions: [{ ...transactions[0]!, id: 99 }],
      entries: [{ ...entries[0]!, id: 99, transaction_id: 99 }],
      expected_partner_payable_subledger: 0,
      expected_builder_receivable_subledger: 0,
    });
    expect(singleLineRecon.ok).toBe(false);
    expect(singleLineRecon.discrepancies.some((d) => d.check_name.includes('minimum line count'))).toBe(true);
  });
});

describe('Proportional clawbacks, FIFO allocation & quarterly grace window', () => {
  it('calculates proportional clawbacks accurately and clamps to unrecovered balance', () => {
    const partial = calculateProportionalClawback({
      original_commission_amount: 10000,
      original_booking_amount: 300000,
      refund_amount: 100000,
    });
    expect(partial.clawback_amount).toBe(3333.33);

    const clamped = calculateProportionalClawback({
      original_commission_amount: 10000,
      original_booking_amount: 300000,
      refund_amount: 300000,
      already_recovered_amount: 3333.33,
    });
    expect(clamped.clawback_amount).toBe(6666.67);
  });

  it('allocates clawbacks FIFO without exceeding payable', () => {
    const plan = allocateClawbacksForPayout({
      total_payable: 25000,
      open_clawbacks: [
        { id: 2, outstanding_amount: 30000, created_at: '2026-12-10T10:00:00Z' },
        { id: 1, outstanding_amount: 10000, created_at: '2026-12-01T10:00:00Z' },
      ],
    });
    expect(plan.total_deducted).toBe(25000);
    expect(plan.allocations).toEqual([
      { clawback_id: 1, applied_amount: 10000, remaining_after: 0, next_status: 'applied_to_payout' },
      { clawback_id: 2, applied_amount: 15000, remaining_after: 15000, next_status: 'partially_recovered' },
    ]);
  });

  it('enforces 5-day grace window after Q4 end (Jan 6 00:01 IST) and quarantines late bookings', () => {
    const schedule = getQuarterSchedule({
      year: 2026,
      quarter: 4,
      grace_window_days: 5,
      timezone: 'Asia/Kolkata',
    });
    expect(schedule.quarter_start_date).toBe('2026-10-01');
    expect(schedule.quarter_end_date).toBe('2026-12-31');
    expect(schedule.grace_period_end_date).toBe('2027-01-05');
    expect(schedule.scheduled_run_at).toBe('2027-01-05T18:31:00.000Z'); // 2027-01-06 00:01 IST

    // Jan 1 & end of Jan 5 IST must be blocked
    expect(canRunQuarterlyTrueUp(schedule, '2027-01-01T00:01:00+05:30').allowed).toBe(false);
    expect(canRunQuarterlyTrueUp(schedule, '2027-01-05T23:59:59+05:30').allowed).toBe(false);
    // Jan 6 00:01 IST allowed
    expect(canRunQuarterlyTrueUp(schedule, '2027-01-06T00:01:00+05:30').allowed).toBe(true);

    // Booking date Dec 30, confirmed Jan 3 IST -> eligible in Q4
    expect(
      classifyBookingForQuarter({
        booking_date: '2026-12-30',
        confirmed_at: '2027-01-03T12:00:00+05:30',
        status: 'confirmed',
        schedule,
      }),
    ).toBe('eligible');

    // Booking date Dec 30, confirmed Jan 6 IST -> late_post_finalization (quarantined)
    expect(
      classifyBookingForQuarter({
        booking_date: '2026-12-30',
        confirmed_at: '2027-01-06T09:00:00+05:30',
        status: 'confirmed',
        schedule,
      }),
    ).toBe('late_post_finalization');

    // Cancelled Dec booking -> ineligible_status
    expect(
      classifyBookingForQuarter({
        booking_date: '2026-12-15',
        confirmed_at: '2026-12-16T09:00:00+05:30',
        status: 'cancelled',
        schedule,
      }),
    ).toBe('ineligible_status');
  });
});
