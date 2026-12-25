import { z } from 'zod';

export const seDateRangeQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  bypass_cache: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

export const seSiteVisitIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const seCompleteSiteVisitSchema = z.object({
  outcome: z.enum(['liked', 'interested', 'not_interested', 'other']),
  feedback: z.string().trim().min(5, 'Feedback must be at least 5 characters').max(1500),
  next_step: z.enum(['create_booking', 'schedule_followup', 'none']).optional().default('none'),
});
