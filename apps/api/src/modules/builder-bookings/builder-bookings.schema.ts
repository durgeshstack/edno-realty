import { z } from 'zod';

export const listBuilderBookingsQuerySchema = z.object({
  status: z
    .enum([
      'all',
      'pending',
      'builder_confirmed',
      'crm_verified',
      'confirmed',
      'rejected',
      'cancelled',
      'auto_cancelled',
    ])
    .optional()
    .default('all'),
  project_id: z.string().optional().default('all'),
  pending_only: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  search: z.string().trim().max(120).optional().default(''),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  sort: z.enum(['newest', 'deadline', 'value', 'status']).optional().default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const confirmBuilderBookingSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

export const rejectBuilderBookingSchema = z.object({
  reason: z
    .string()
    .trim()
    .refine(
      (val) => val.length === 0 || (val.length >= 10 && val.length <= 500),
      'Rejection reason must be between 10 and 500 characters if provided',
    )
    .optional(),
});

export type ListBuilderBookingsQuery = z.infer<typeof listBuilderBookingsQuerySchema>;
export type ConfirmBuilderBookingInput = z.infer<typeof confirmBuilderBookingSchema>;
export type RejectBuilderBookingInput = z.infer<typeof rejectBuilderBookingSchema>;
