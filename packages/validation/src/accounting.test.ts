import { describe, expect, it } from 'vitest';
import {
  accountingSettingsSchema,
  markPayoutPaidSchema,
  receiveBuilderCommissionSchema,
  requestPartnerPayoutSchema,
  reverseTransactionSchema,
  runQuarterlyTrueUpSchema,
  triggerClawbackSchema,
} from './accounting.js';

describe('Accounting Zod schemas', () => {
  it('validates builder receipt TDS <= received amount', () => {
    expect(
      receiveBuilderCommissionSchema.safeParse({
        received_amount: 100000,
        tds_deducted: 2000,
        received_date: '2026-12-20',
        payment_reference: 'NEFT-1234',
      }).success,
    ).toBe(true);

    expect(
      receiveBuilderCommissionSchema.safeParse({
        received_amount: 10000,
        tds_deducted: 20000,
        received_date: '2026-12-20',
        payment_reference: 'NEFT-1234',
      }).success,
    ).toBe(false);
  });

  it('validates mark paid, reversal, and settings schemas', () => {
    expect(
      markPayoutPaidSchema.safeParse({
        payment_mode: 'NEFT',
        payment_reference: 'UTR-9988',
        payout_date: '2026-12-21',
      }).success,
    ).toBe(true);
    expect(reverseTransactionSchema.safeParse({ reason: 'ok' }).success).toBe(false);
    expect(
      accountingSettingsSchema.safeParse({
        min_payout_threshold: 1000,
        partner_tds_percent: 2,
        builder_tds_percent: 2,
        true_up_window_days: 5,
      }).success,
    ).toBe(true);
  });

  it('rejects duplicate allocation IDs and incomplete partial-refund clawback payloads', () => {
    expect(
      requestPartnerPayoutSchema.safeParse({
        selected_commission_ids: [1, 1],
      }).success,
    ).toBe(false);

    expect(
      triggerClawbackSchema.safeParse({
        partner_id: 10,
        booking_id: 100,
        reason: 'partial_refund',
        original_commission_amount: 10000,
        already_paid: true,
        days_since_confirm: 5,
      }).success,
    ).toBe(false);

    expect(
      triggerClawbackSchema.safeParse({
        partner_id: 10,
        booking_id: 100,
        reason: 'partial_refund',
        original_commission_amount: 10000,
        original_booking_amount: 100000,
        refund_amount: 40000,
        already_paid: true,
        days_since_confirm: 5,
      }).success,
    ).toBe(true);

    expect(
      runQuarterlyTrueUpSchema.safeParse({
        partner_id: 10,
        commission_rule_id: 1,
        period_year: 2026,
        period_quarter: 4,
      }).success,
    ).toBe(true);
  });
});
