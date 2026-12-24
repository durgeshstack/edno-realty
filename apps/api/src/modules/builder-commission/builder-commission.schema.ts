import { z } from 'zod';

export const listBuilderCommissionQuerySchema = z.object({
  status: z
    .enum(['all', 'pending', 'partial', 'received', 'reversed'])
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
  sort: z
    .enum(['newest', 'highest_payable', 'outstanding_first'])
    .optional()
    .default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export type ListBuilderCommissionQuery = z.infer<typeof listBuilderCommissionQuerySchema>;
