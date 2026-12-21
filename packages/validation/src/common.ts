import { z } from 'zod';
import { DEFAULT_PAGINATION } from '@real-estate/shared';

export const uuidSchema = z.string().uuid('Invalid identifier format');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Please provide a valid email address')
  .max(255, 'Email must not exceed 255 characters');

export const passwordSchema = z
  .string()
  .min(6, 'Password must be at least 6 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

export const nonEmptyStringSchema = (label = 'Field', max = 255) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must not exceed ${max} characters`);

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGINATION.PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(DEFAULT_PAGINATION.MAX_LIMIT)
    .default(DEFAULT_PAGINATION.LIMIT),
});

export const sortQuerySchema = z.object({
  sortBy: z.string().trim().min(1).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const listQuerySchema = paginationQuerySchema.merge(sortQuerySchema).extend({
  search: z.string().trim().max(200).optional(),
});

export const idParamSchema = z.object({
  id: uuidSchema,
});

export const dropdownOptionSchema = z.object({
  value: z.union([z.string(), z.number()]),
  label: z.string(),
  disabled: z.boolean().optional(),
  description: z.string().optional(),
  extra: z.record(z.unknown()).optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type SortQuery = z.infer<typeof sortQuerySchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
export type IdParam = z.infer<typeof idParamSchema>;
