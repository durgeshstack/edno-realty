import { z } from 'zod';

export const ccmDateRangeQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  bypass_cache: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

export const ccmLeadIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const ccmQuickAssignSchema = z.object({
  assigned_to: z.coerce.number().int().positive(),
  reason: z.string().trim().max(250).optional(),
});
