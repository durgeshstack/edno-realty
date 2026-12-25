import { z } from 'zod';

export const cceDateRangeQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  bypass_cache: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

export const cceLeadIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const cceQuickCallSchema = z.object({
  call_outcome: z.enum(['connected', 'no_answer', 'busy', 'wrong_number']),
  outcome_detail: z.enum(['interested', 'not_interested', 'follow_up_needed', 'site_visit_requested', 'other']),
  notes: z.string().trim().max(1500).optional(),
  duration_seconds: z.coerce.number().int().nonnegative().max(86400).optional(),
  next_followup_at: z.string().trim().optional(),
});
