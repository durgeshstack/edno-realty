import { z } from 'zod';

export const cityBuildersListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  type: z.enum(['international', 'national', 'regional', 'local', 'all']).optional().default('all'),
  status: z.enum(['active', 'suspended', 'all']).optional().default('all'),
  project_type: z.enum(['residential', 'commercial', 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort_by: z.enum(['name', 'created_at', 'projects_count']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});

export type CityBuildersListQueryInput = z.infer<typeof cityBuildersListQuerySchema>;

export const cityPartnersListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.enum(['professional', 'individual', 'all']).optional().default('all'),
  status: z.enum(['approved', 'suspended', 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort_by: z
    .enum(['name', 'created_at', 'leads_count', 'bookings_count'])
    .optional()
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});

export type CityPartnersListQueryInput = z.infer<typeof cityPartnersListQuerySchema>;
