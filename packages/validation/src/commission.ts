import { z } from 'zod';
import { validateCommissionSlabs } from '@real-estate/shared';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const isoDateSchema = z
  .string()
  .regex(isoDateRegex, 'Date must be in YYYY-MM-DD format');

export const partnerCategoryScopeSchema = z.enum(['professional', 'individual', 'any']);

export const commissionBaseTypeSchema = z.enum([
  'agreement_value',
  'unit_price',
  'agreement_plus_gst',
  'agreement_minus_gst',
  'agreement_minus_discount',
  'custom_flat_amount',
]);

export const evaluationPeriodSchema = z.enum(['monthly', 'quarterly']);

export const slabCalculationTypeSchema = z.enum(['all_units', 'incremental']);

export const commissionSlabSchema = z.object({
  id: z.number().int().positive().optional(),
  min_units: z.number().int().min(1, 'min_units must be an integer >= 1'),
  max_units: z.number().int().min(1, 'max_units must be an integer >= 1').nullable(),
  rate_percent: z
    .number()
    .min(0.1, 'rate_percent must be at least 0.1%')
    .max(10, 'rate_percent must not exceed 10%'),
  flat_bonus_amount: z.number().min(0, 'flat_bonus_amount cannot be negative').default(0),
  extra_rate_percent: z.number().min(0, 'extra_rate_percent cannot be negative').default(0),
});

export const commissionSlabsArraySchema = z
  .array(commissionSlabSchema)
  .min(1, 'Add at least one commission slab.')
  .superRefine((slabs, ctx) => {
    const { errors } = validateCommissionSlabs(slabs);
    for (const message of errors) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message,
      });
    }
  });

export const createCommissionRuleSchema = z
  .object({
    rule_name: z.string().trim().min(2).max(200),
    project_id: z.number().int().positive(),
    partner_category: partnerCategoryScopeSchema,
    commission_base_type: commissionBaseTypeSchema,
    custom_commission_base: z.number().positive().nullable().optional(),
    evaluation_period: evaluationPeriodSchema,
    slab_calculation_type: slabCalculationTypeSchema,
    effective_from: isoDateSchema,
    effective_to: isoDateSchema.nullable().optional(),
    notes: z.string().trim().max(2000).optional().default(''),
    slabs: commissionSlabsArraySchema,
  })
  .superRefine((data, ctx) => {
    if (
      data.commission_base_type === 'custom_flat_amount' &&
      (!data.custom_commission_base || data.custom_commission_base <= 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['custom_commission_base'],
        message: 'custom_commission_base must be > 0 when commission_base_type is custom_flat_amount.',
      });
    }
    if (data.effective_to && data.effective_to < data.effective_from) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['effective_to'],
        message: 'effective_to must be on or after effective_from.',
      });
    }
  });

/**
 * Strict schema for rule updates — locked structural fields are rejected outright
 * via `.strict()`.
 */
export const updateCommissionRuleSchema = z
  .object({
    rule_name: z.string().trim().min(2).max(200).optional(),
    effective_to: isoDateSchema.nullable().optional(),
    notes: z.string().trim().max(2000).optional(),
    slabs: commissionSlabsArraySchema.optional(),
  })
  .strict();

export const cloneCommissionRuleSchema = z
  .object({
    rule_name: z.string().trim().min(2).max(200),
    effective_from: isoDateSchema,
    effective_to: isoDateSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.effective_to && data.effective_to < data.effective_from) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['effective_to'],
        message: 'effective_to must be on or after effective_from.',
      });
    }
  });

export const createCampaignBonusSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    description: z.string().trim().max(2000).optional().default(''),
    start_date: isoDateSchema,
    end_date: isoDateSchema,
    project_id: z.number().int().positive().nullable().optional(),
    partner_category: partnerCategoryScopeSchema.nullable().optional(),
    property_type: z.string().trim().max(50).nullable().optional(),
    min_units: z.number().int().min(0).default(0),
    bonus_type: z.enum(['flat', 'extra_percent']),
    bonus_value: z.number().positive('bonus_value must be > 0'),
    applicability: z.enum(['per_booking', 'once_per_partner']),
  })
  .superRefine((data, ctx) => {
    if (data.end_date <= data.start_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['end_date'],
        message: 'end_date must be after start_date.',
      });
    }
  });

export const builderCommissionPercentSchema = z.object({
  percent: z.number().min(0.1).max(10),
});

export type CreateCommissionRuleInput = z.infer<typeof createCommissionRuleSchema>;
export type UpdateCommissionRuleInput = z.infer<typeof updateCommissionRuleSchema>;
export type CloneCommissionRuleInput = z.infer<typeof cloneCommissionRuleSchema>;
export type CreateCampaignBonusInput = z.infer<typeof createCampaignBonusSchema>;
