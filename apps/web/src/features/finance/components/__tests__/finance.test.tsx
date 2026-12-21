import { render, screen } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { computeBalanceSheet, computeTrialBalance, runReconciliationCheck } from '@real-estate/shared';
import {
  computeExpectedPartnerPayableSubledger,
  computeExpectedPartnerReceivableSubledger,
  useFinanceStore,
} from '../../stores/finance-store';
import { buildInitialFinanceSeed } from './fixtures';
import { BuilderCommissionsPage } from '../builder-commissions-page';
import { ClawbacksPage } from '../clawbacks-page';
import { FinanceOverviewPage } from '../finance-overview-page';
import { FinancialReportsPage } from '../financial-reports-page';
import { PartnerCommissionPortalPage } from '../partner-commission-portal-page';
import { PartnerPayoutsPage } from '../partner-payouts-page';
import { TransactionsLedgerPage } from '../transactions-ledger-page';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  }
});

beforeEach(() => {
  useFinanceStore.setState({ ...buildInitialFinanceSeed() });
});

describe('Finance store double-entry workflows', () => {
  it('starts with balanced Trial Balance, Balance Sheet, and clean Reconciliation', () => {
    const s = useFinanceStore.getState();
    const tb = computeTrialBalance({ accounts: s.accounts, transactions: s.transactions, entries: s.entries });
    const bs = computeBalanceSheet({ accounts: s.accounts, transactions: s.transactions, entries: s.entries });
    const recon = runReconciliationCheck({
      transactions: s.transactions,
      entries: s.entries,
      expected_partner_payable_subledger: computeExpectedPartnerPayableSubledger(
        s.partnerCommissions,
        s.quarterlyTrueUps,
      ),
      expected_builder_receivable_subledger: s.builderCommissions
        .filter((b) => b.status === 'pending' || b.status === 'partial')
        .reduce((sum, b) => sum + (b.expected_amount - b.received_amount), 0),
      expected_partner_receivable_subledger: computeExpectedPartnerReceivableSubledger(s.clawbacks),
    });

    expect(tb.balanced).toBe(true);
    expect(bs.balanced).toBe(true);
    expect(recon.ok).toBe(true);
  });

  it('allows immediate partner payout even before builder pays (Q3: D-18 removed)', () => {
    // Partner 11 (Royal Realty) has ₹64,000 payable while Builder commission #51 is still 'pending'
    const req = useFinanceStore.getState().requestPayout(11, 'Request before builder pays');
    expect(req.ok).toBe(true);

    const approve = useFinanceStore.getState().approvePayout(req.createdId!, 'Accountant');
    expect(approve.ok).toBe(true);

    const paid = useFinanceStore.getState().markPayoutPaid(
      req.createdId!,
      { payment_mode: 'NEFT', payment_reference: 'UTR-11', payout_date: '2026-12-21', notes: '' },
      'Accountant',
    );
    expect(paid.ok).toBe(true);

    const s = useFinanceStore.getState();
    expect(s.builderCommissions.find((b) => b.id === 51)?.status).toBe('pending');
    expect(s.partnerCommissions.find((c) => c.partner_id === 11)?.status).toBe('paid');
    expect(
      computeBalanceSheet({ accounts: s.accounts, transactions: s.transactions, entries: s.entries }).balanced,
    ).toBe(true);
  });

  it('tracks partial builder receipt with TDS without affecting partner commission', () => {
    const partial = useFinanceStore.getState().receiveBuilderCommission(
      51,
      { received_amount: 100000, tds_deducted: 2000, received_date: '2026-12-21', payment_reference: 'PART-1' },
      'Accountant',
    );
    expect(partial.ok).toBe(true);
    expect(useFinanceStore.getState().builderCommissions.find((b) => b.id === 51)?.status).toBe('partial');

    const full = useFinanceStore.getState().receiveBuilderCommission(
      51,
      { received_amount: 156000, tds_deducted: 3120, received_date: '2026-12-22', payment_reference: 'PART-2' },
      'Accountant',
    );
    expect(full.ok).toBe(true);
    expect(useFinanceStore.getState().builderCommissions.find((b) => b.id === 51)?.status).toBe('received');
  });

  it('auto-deducts clawback on next payout, enforces explicit allocations, and enforces grace window', () => {
    const cb = useFinanceStore.getState().triggerClawback({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      booking_id: 100,
      booking_code: 'BOOK-2026-0001',
      partner_commission_id: 1,
      amount: 30000,
      already_paid: true,
      days_since_confirm: 10,
      actor_name: 'Accountant',
    });
    expect(cb.ok).toBe(true);

    // Repeat cancel -> idempotent, no duplicate clawback
    const cbDup = useFinanceStore.getState().triggerClawback({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      booking_id: 100,
      booking_code: 'BOOK-2026-0001',
      partner_commission_id: 1,
      amount: 30000,
      already_paid: true,
      days_since_confirm: 10,
      actor_name: 'Accountant',
    });
    expect(cbDup.reused).toBe(true);
    expect(useFinanceStore.getState().clawbacks).toHaveLength(1);

    // Payout selecting only commission #1 (₹10,000) partially recovers ₹30,000 clawback (₹20,000 stays due!)
    const partialPayout = useFinanceStore.getState().requestPayout(10, 'Partial CB test', {
      selectedCommissionIds: [1],
      selectedTrueUpIds: [],
    });
    expect(partialPayout.ok).toBe(true);
    const pItem = useFinanceStore.getState().payouts.find((p) => p.id === partialPayout.createdId);
    expect(pItem?.total_payable).toBe(10000);
    expect(pItem?.clawback_deduction).toBe(10000);
    expect(pItem?.tds_deduction).toBe(0);
    expect(pItem?.net_amount).toBe(0);

    // Approve + mark paid settles ONLY commission #1; Q3 true-up #20 remains calculated
    expect(useFinanceStore.getState().approvePayout(partialPayout.createdId!, 'Accountant').ok).toBe(true);
    const txnCountBefore = useFinanceStore.getState().transactions.length;
    const paid1 = useFinanceStore.getState().markPayoutPaid(
      partialPayout.createdId!,
      { payment_mode: 'NEFT', payment_reference: 'UTR-PART', payout_date: '2026-12-21', notes: '', idempotency_key: 'k-part-1' },
      'Accountant',
    );
    const paidDup = useFinanceStore.getState().markPayoutPaid(
      partialPayout.createdId!,
      { payment_mode: 'NEFT', payment_reference: 'UTR-PART', payout_date: '2026-12-21', notes: '', idempotency_key: 'k-part-1' },
      'Accountant',
    );
    expect(paid1.ok).toBe(true);
    expect(paidDup.reused).toBe(true);
    expect(useFinanceStore.getState().transactions.length).toBe(txnCountBefore + 1);
    expect(useFinanceStore.getState().partnerCommissions.find((c) => c.id === 1)?.status).toBe('paid');
    expect(useFinanceStore.getState().quarterlyTrueUps.find((tu) => tu.id === 20)?.status).toBe('calculated');
    expect(useFinanceStore.getState().clawbacks[0]?.status).toBe('partially_recovered');
    expect(useFinanceStore.getState().clawbacks[0]?.outstanding_amount).toBe(20000);

    // Control accounts 2001, 1010, and 1020 must ALL reconcile cleanly after partial recovery!
    const s = useFinanceStore.getState();
    expect(
      runReconciliationCheck({
        transactions: s.transactions,
        entries: s.entries,
        expected_partner_payable_subledger: computeExpectedPartnerPayableSubledger(s.partnerCommissions, s.quarterlyTrueUps),
        expected_builder_receivable_subledger: s.builderCommissions
          .filter((b) => b.status === 'pending' || b.status === 'partial')
          .reduce((sum, b) => sum + (b.expected_amount - b.received_amount), 0),
        expected_partner_receivable_subledger: computeExpectedPartnerReceivableSubledger(s.clawbacks),
      }).ok,
    ).toBe(true);

    // Duplicate Q3 2026 true-up for partner 10 blocked & premature Q4 2026 blocked before grace window closes
    const dupTrueUp = useFinanceStore.getState().postQuarterlyTrueUp({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      period_year: 2026,
      period_quarter: 3,
      base_true_up_delta: 45000,
      slab_bonus_amount: 25000,
      campaign_bonus_amount: 50000,
      now_iso: '2026-10-06T00:01:00+05:30',
    });
    expect(dupTrueUp.ok).toBe(false);

    const prematureQ4 = useFinanceStore.getState().postQuarterlyTrueUp({
      partner_id: 10,
      partner_name: 'Sharma Properties',
      period_year: 2026,
      period_quarter: 4,
      base_true_up_delta: 10000,
      slab_bonus_amount: 0,
      campaign_bonus_amount: 0,
      now_iso: '2027-01-01T00:01:00+05:30',
    });
    expect(prematureQ4.ok).toBe(false);
    expect(prematureQ4.error).toMatch(/grace window/i);
  });

  it('reverses transactions immutably and keeps books balanced', () => {
    const rev = useFinanceStore.getState().reverseTransaction(2, 'Correction test', 'Accountant');
    expect(rev.ok).toBe(true);
    const s = useFinanceStore.getState();
    expect(s.transactions.some((t) => t.is_reversal && t.reversal_of_transaction_id === 2)).toBe(true);
    expect(
      computeTrialBalance({ accounts: s.accounts, transactions: s.transactions, entries: s.entries }).balanced,
    ).toBe(true);
  });
});

describe('Finance UI screens rendering', () => {
  it('renders overview, payouts, builder commissions, clawbacks, ledger, reports, and partner portal', () => {
    const { rerender } = render(<FinanceOverviewPage />);
    expect(screen.getByText('Finance & Double-Entry Accounting')).toBeInTheDocument();
    expect(screen.getByText(/Ledger Balanced & Reconciled/i)).toBeInTheDocument();

    rerender(<PartnerPayoutsPage />);
    expect(screen.getByRole('heading', { level: 1, name: /Payout Requests/i })).toBeInTheDocument();

    rerender(<BuilderCommissionsPage />);
    expect(screen.getByText('Builder Commissions (Receivable)')).toBeInTheDocument();

    rerender(<ClawbacksPage />);
    expect(screen.getByText('Commission Clawbacks')).toBeInTheDocument();

    rerender(<TransactionsLedgerPage />);
    expect(screen.getByText('Transactions, Immutable Ledger & COA')).toBeInTheDocument();

    rerender(<FinancialReportsPage />);
    expect(screen.getByText('Financial Reports & Reconciliation')).toBeInTheDocument();
    expect(screen.getByText(/Reconciliation OK/i)).toBeInTheDocument();

    rerender(<PartnerCommissionPortalPage partnerId={10} />);
    expect(screen.getByText('My Commission (Partner Portal)')).toBeInTheDocument();
  });
});
