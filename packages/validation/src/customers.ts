import { z } from 'zod';
import {
  CUSTOMER_ATTRIBUTION_TYPES,
  CUSTOMER_SOURCES,
  CUSTOMER_STATUSES,
} from '@real-estate/shared';

const optionalConsentQuery = z.preprocess((v) => {
  if (v === undefined || v === null || v === '' || v === 'all') return 'all';
  if (v === true || v === 'true' || v === '1') return 'true';
  if (v === false || v === 'false' || v === '0') return 'false';
  return v;
}, z.enum(['true', 'false', 'all']).optional().default('all'));

export const customerListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  source: z.enum([...CUSTOMER_SOURCES, 'all']).optional().default('all'),
  partner_id: z.coerce.number().int().positive().optional(),
  attribution_type: z.enum([...CUSTOMER_ATTRIBUTION_TYPES, 'all']).optional().default('all'),
  consent_given: optionalConsentQuery,
  status: z.enum([...CUSTOMER_STATUSES, 'all']).optional().default('all'),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date_from (YYYY-MM-DD)').optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date_to (YYYY-MM-DD)').optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort_by: z.enum(['name', 'created_at', 'last_login_at']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});

export type CustomerListQueryInput = z.infer<typeof customerListQuerySchema>;

export const customerTimelineQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export type CustomerTimelineQueryInput = z.infer<typeof customerTimelineQuerySchema>;

export const updateCustomerSchema = z.object({
  first_name: z
    .string()
    .trim()
    .min(1, 'First name is required')
    .max(100, 'First name cannot exceed 100 characters'),
  last_name: z
    .string()
    .trim()
    .max(100, 'Last name cannot exceed 100 characters')
    .optional()
    .default(''),
  email: z
    .string()
    .trim()
    .email('Valid email is required')
    .max(150)
    .nullable()
    .optional()
    .or(z.literal('')),
  mobile: z.string().trim().regex(/^\d{10}$/, 'Mobile must be exactly 10 digits'),
  address: z
    .string()
    .trim()
    .max(500, 'Address cannot exceed 500 characters')
    .nullable()
    .optional()
    .or(z.literal('')),
  edit_reason: z
    .string()
    .trim()
    .min(10, 'Edit reason is required (10–500 characters)')
    .max(500, 'Edit reason cannot exceed 500 characters'),
});

export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
