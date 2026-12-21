import { z } from 'zod';

export const cityStatusSchema = z.enum(['active', 'inactive']);

export const listCitiesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  state_id: z.coerce.number().int().positive().optional(),
  status: cityStatusSchema.optional(),
  admin: z.enum(['assigned', 'unassigned']).optional(),
  show_deleted: z
    .preprocess((val) => val === true || val === 'true' || val === '1', z.boolean())
    .default(false),
  sort_by: z.enum(['name', 'state', 'status', 'created_at']).default('name'),
  sort_order: z.enum(['asc', 'desc']).default('asc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const cityIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const createCitySchema = z.object({
  state_id: z.coerce.number().int().positive(),
  name: z.string().trim().min(2, 'City name must be at least 2 characters').max(100),
  city_admin_id: z.coerce.number().int().positive().nullable().optional().default(null),
  status: cityStatusSchema.default('active'),
});

export const updateCitySchema = z.object({
  name: z.string().trim().min(2, 'City name must be at least 2 characters').max(100).optional(),
  status: cityStatusSchema.optional(),
});

export const assignCityAdminSchema = z.object({
  city_admin_id: z.coerce.number().int().positive(),
});

export const bulkCreateCitiesSchema = z.object({
  rows: z
    .array(
      z.object({
        state_id: z.coerce.number().int().positive(),
        name: z.string().trim().min(2).max(100),
        status: cityStatusSchema.default('active'),
      }),
    )
    .min(1)
    .max(1000),
});

export type ListCitiesQuery = z.infer<typeof listCitiesQuerySchema>;
export type CreateCityInput = z.infer<typeof createCitySchema>;
export type UpdateCityInput = z.infer<typeof updateCitySchema>;
export type BulkCreateCitiesInput = z.infer<typeof bulkCreateCitiesSchema>;
