import { z } from 'zod';
import { isoDateSchema } from './commission.js';

export const accountTypeSchema = z.enum(['asset', 'liability', 'income', 'expense', 'equity']);

export const createChartOfAccountSchema = z.object({
  account_code: z.string().trim().min(3).max(20),
  account_name: z.string().trim().min(2).max(200),
  account_type: accountTypeSchema,
  account_subtype: z.string().trim().min(2).max(50).default('current_asset'),
});

export const requestPartnerPayoutSchema = z.object({
  notes: z.string().trim().max(500).optional().default(''),
  selected_commission_ids: z
    .array(z.number().int().positive())
    .optional()
    .refine(
      (ids) => !ids || new Set(ids).size === ids.length,
      'Duplicate commission IDs are not allowed.',
    ),
  selected_true_up_ids: z
    .array(z.number().int().positive())
    .optional()
    .refine(
      (ids) => !ids || new Set(ids).size === ids.length,
      'Duplicate quarterly true-up IDs are not allowed.',
    ),
  idempotency_key: z.string().trim().min(4).max(120).optional(),
});

export const markPayoutPaidSchema = z.object({
  payment_mode: z.enum(['NEFT', 'RTGS', 'UPI', 'Cheque']),
  payment_reference: z.string().trim().min(3).max(150),
  payout_date: isoDateSchema,
  notes: z.string().trim().max(500).optional().default(''),
  idempotency_key: z.string().trim().min(4).max(120).optional(),
});

export const triggerClawbackSchema = z
  .object({
    partner_id: z.number().int().positive(),
    booking_id: z.number().int().positive(),
    partner_commission_id: z.number().int().positive().nullable().optional().default(null),
    reason: z.enum(['booking_cancelled', 'partial_refund', 'dispute']),
    original_commission_amount: z.number().positive(),
    original_booking_amount: z.number().positive().optional(),
    refund_amount: z.number().positive().optional(),
    already_paid: z.boolean(),
    days_since_confirm: z.number().int().min(0),
    idempotency_key: z.string().trim().min(4).max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.reason === 'partial_refund') {
      if (!data.original_booking_amount || !data.refund_amount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['refund_amount'],
          message: 'Partial refund requires both original_booking_amount and refund_amount.',
        });
      } else if (data.refund_amount > data.original_booking_amount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['refund_amount'],
          message: 'Refund amount cannot exceed original booking amount.',
        });
      }
    }
  });

export const runQuarterlyTrueUpSchema = z.object({
  partner_id: z.number().int().positive(),
  commission_rule_id: z.number().int().positive(),
  period_year: z.number().int().min(2020).max(2100),
  period_quarter: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  grace_window_days: z.number().int().min(0).max(30).default(5),
  timezone: z.string().trim().min(2).max(64).default('Asia/Kolkata'),
});

export const receiveBuilderCommissionSchema = z
  .object({
    received_amount: z.number().positive('Received amount must be > 0'),
    tds_deducted: z.number().min(0, 'TDS cannot be negative').default(0),
    received_date: isoDateSchema,
    payment_reference: z.string().trim().min(3).max(100),
  })
  .superRefine((data, ctx) => {
    if (data.tds_deducted > data.received_amount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['tds_deducted'],
        message: 'TDS deducted cannot exceed gross received amount.',
      });
    }
  });

export const reverseTransactionSchema = z.object({
  reason: z.string().trim().min(5, 'Reversal reason is required (min 5 chars)').max(500),
});

export const manualAdjustmentSchema = z.object({
  description: z.string().trim().min(5).max(300),
  transaction_date: isoDateSchema,
  lines: z
    .array(
      z.object({
        account_code: z.string().trim().min(1),
        party_type: z.enum(['builder', 'partner', 'company']).nullable(),
        party_id: z.number().int().positive().nullable(),
        debit_amount: z.number().min(0),
        credit_amount: z.number().min(0),
        narration: z.string().trim().min(1).max(300),
      }),
    )
    .min(2, 'At least 2 lines are required for a balanced entry.'),
});

export const accountingSettingsSchema = z.object({
  min_payout_threshold: z.number().min(0),
  partner_tds_percent: z.number().min(0).max(30),
  builder_tds_percent: z.number().min(0).max(30),
  true_up_window_days: z.number().int().min(0).max(30),
  timezone: z.string().trim().min(2).max(64).default('Asia/Kolkata'),
});

export type RequestPartnerPayoutInput = z.input<typeof requestPartnerPayoutSchema>;
export type MarkPayoutPaidInput = z.input<typeof markPayoutPaidSchema>;
export type TriggerClawbackInput = z.input<typeof triggerClawbackSchema>;
export type RunQuarterlyTrueUpInput = z.input<typeof runQuarterlyTrueUpSchema>;
