import { z } from 'zod';

export const listBuilderInventoryQuerySchema = z.object({
  project_id: z.string().optional().default('all'),
  status: z
    .enum(['all', 'available', 'on_hold', 'booked', 'sold', 'blocked'])
    .optional()
    .default('all'),
  pending_only: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  search: z.string().trim().max(120).optional().default(''),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const priceChangeSchema = z.object({
  new_price: z.coerce.number().positive('New price must be greater than 0'),
  notes: z.string().trim().max(500).optional(),
});

export const statusChangeSchema = z.object({
  new_status: z.enum(['available', 'on_hold', 'blocked']),
  notes: z.string().trim().max(500).optional(),
});

export const removalRequestSchema = z.object({
  notes: z.string().trim().max(500).optional(),
});

export const newUnitProposalSchema = z.object({
  project_id: z.coerce.number().int().positive('Project is required'),
  unit_number: z.string().trim().min(1, 'Unit number is required').max(50),
  floor: z.string().trim().min(1, 'Floor is required').max(20),
  unit_type: z.string().trim().min(1, 'Unit type is required').max(50),
  area_sqft: z.coerce.number().min(100, 'Area must be at least 100 sqft').max(10000),
  price: z.coerce.number().positive('Price must be greater than 0'),
  status: z.enum(['available', 'on_hold', 'blocked']).default('available'),
  notes: z.string().trim().max(500).optional(),
});

export const bulkPriceChangeSchema = z.object({
  items: z
    .array(
      z.object({
        unit_id: z.coerce.number().int().positive(),
        new_price: z.coerce.number().positive('New price must be greater than 0'),
      }),
    )
    .min(1, 'Select at least 1 unit')
    .max(100, 'Maximum 100 units allowed per bulk request'),
  notes: z.string().trim().max(500).optional(),
});

export const listChangeRequestsQuerySchema = z.object({
  project_id: z.string().optional().default('all'),
  change_type: z
    .enum(['all', 'price', 'status', 'new_unit', 'removal'])
    .optional()
    .default('all'),
  status: z
    .enum(['all', 'pending', 'verified', 'rejected', 'superseded', 'cancelled'])
    .optional()
    .default('all'),
  search: z.string().trim().max(120).optional().default(''),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export type ListBuilderInventoryQuery = z.infer<typeof listBuilderInventoryQuerySchema>;
export type PriceChangeInput = z.infer<typeof priceChangeSchema>;
export type StatusChangeInput = z.infer<typeof statusChangeSchema>;
export type RemovalRequestInput = z.infer<typeof removalRequestSchema>;
export type NewUnitProposalInput = z.infer<typeof newUnitProposalSchema>;
export type BulkPriceChangeInput = z.infer<typeof bulkPriceChangeSchema>;
export type ListChangeRequestsQuery = z.infer<typeof listChangeRequestsQuerySchema>;
