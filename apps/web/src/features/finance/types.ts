import type {
  AccountingTransactionRecord,
  ChartOfAccountRecord,
  LedgerEntryRecord,
} from '@real-estate/shared';

export type PartnerCommissionStatus =
  | 'calculated'
  | 'payable'
  | 'reserved'
  | 'paid'
  | 'partially_paid'
  | 'reversed'
  | 'clawback_pending';

export type QuarterlyTrueUpStatus =
  | 'calculated'
  | 'reserved'
  | 'paid'
  | 'partially_paid'
  | 'reversed';

export type BuilderCommissionStatus = 'pending' | 'partial' | 'received' | 'reversed';

export type PayoutStatus = 'pending' | 'approved' | 'paid' | 'cancelled' | 'failed';

export type ClawbackStatus =
  | 'pending'
  | 'partially_recovered'
  | 'applied_to_payout'
  | 'manual_invoice'
  | 'resolved';

export type PayoutPaymentMode = 'NEFT' | 'RTGS' | 'UPI' | 'Cheque';

export interface PartnerCommissionItem {
  id: number;
  partner_id: number;
  partner_name: string;
  booking_id: number | null;
  booking_code: string;
  project_name: string;
  entry_kind: 'advance';
  base_amount: number;
  rate_percent: number;
  total_amount: number;
  allocated_amount: number;
  paid_amount: number;
  reversed_amount: number;
  status: PartnerCommissionStatus;
  transaction_id: number;
  created_at: string;
  paid_at: string | null;
}

export interface QuarterlyTrueUpItem {
  id: number;
  partner_id: number;
  partner_name: string;
  commission_rule_id: number;
  period_year: number;
  period_quarter: 1 | 2 | 3 | 4;
  period_label: string;
  quarter_start_date: string;
  quarter_end_date: string;
  grace_window_days: number;
  grace_period_end_date: string;
  timezone: string;
  scheduled_run_at: string;
  finalized_at: string;
  included_booking_ids: number[];
  excluded_booking_ids: number[];
  late_booking_ids: number[];
  base_true_up_delta: number;
  slab_bonus_amount: number;
  campaign_bonus_amount: number;
  delta_amount: number;
  allocated_amount: number;
  paid_amount: number;
  status: QuarterlyTrueUpStatus;
  transaction_id: number | null;
  run_idempotency_key: string;
  paid_at: string | null;
}

export interface PayoutAllocationItem {
  id: number;
  payout_id: number;
  source_type: 'partner_commission' | 'quarterly_true_up';
  partner_commission_id: number | null;
  quarterly_true_up_id: number | null;
  label: string;
  allocated_amount: number;
  status: 'reserved' | 'paid' | 'released';
}

export interface PayoutClawbackAllocationItem {
  id: number;
  payout_id: number;
  clawback_id: number;
  applied_amount: number;
  status: 'reserved' | 'applied' | 'released';
}

export interface BuilderCommissionItem {
  id: number;
  builder_id: number;
  builder_name: string;
  project_name: string;
  booking_id: number;
  booking_code: string;
  base_amount_snapshot: number;
  builder_commission_percent: number;
  expected_amount: number;
  received_amount: number;
  tds_deducted: number;
  received_date: string | null;
  payment_reference: string | null;
  status: BuilderCommissionStatus;
  receivable_transaction_id: number;
  receipt_transaction_id: number | null;
  reversal_transaction_id: number | null;
}

export interface PartnerPayoutItem {
  id: number;
  payout_code: string;
  partner_id: number;
  partner_name: string;
  total_payable: number;
  clawback_deduction: number;
  tds_deduction: number;
  net_amount: number;
  payment_mode: PayoutPaymentMode | null;
  payment_reference: string | null;
  payout_date: string | null;
  status: PayoutStatus;
  transaction_id: number | null;
  idempotency_key: string | null;
  mark_paid_idempotency_key: string | null;
  requested_at: string;
  approved_by: string | null;
  approved_at: string | null;
  paid_by: string | null;
  paid_at: string | null;
  cancellation_reason: string | null;
  notes: string;
}

export interface ClawbackItem {
  id: number;
  partner_id: number;
  partner_name: string;
  booking_id: number;
  booking_code: string;
  partner_commission_id: number | null;
  clawback_amount: number;
  recovered_amount: number;
  outstanding_amount: number;
  refund_ratio: number;
  reason: 'booking_cancelled' | 'partial_refund' | 'dispute';
  already_paid: boolean;
  beyond_window_manual: boolean;
  status: ClawbackStatus;
  transaction_id: number;
  idempotency_key: string | null;
  applied_to_payout_id: number | null;
  manual_invoice_number: string | null;
  manual_notes: string;
  created_at: string;
}

export interface FinanceSettings {
  min_payout_threshold: number;
  partner_tds_percent: number;
  builder_tds_percent: number;
  true_up_window_days: number;
  timezone: string;
}

export interface FinanceSeedBundle {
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
}
