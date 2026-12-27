import { z } from 'zod';

export const PROJECT_MEDIA_TYPES = [
  'image',
  'video',
  'video_link',
  'floor_plan',
  'stilt_plan',
  'club_house',
  'brochure',
  'price_list',
] as const;

export const addBuilderProjectMediaLinkSchema = z.object({
  url: z.string().trim().url('Please enter a valid video URL (e.g. YouTube/Vimeo/MP4 link)').max(1000),
  label: z.string().trim().max(120).optional(),
});

export type ProjectMediaType = (typeof PROJECT_MEDIA_TYPES)[number];

export const listBuilderProjectsQuerySchema = z.object({
  status: z
    .enum(['all', 'draft', 'pending_approval', 'published', 'rejected', 'archived'])
    .optional()
    .default('all'),
  project_type: z.enum(['all', 'residential', 'commercial']).optional().default('all'),
  city_id: z.string().optional().default('all'),
  search: z.string().trim().max(120).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const createBuilderProjectSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(200),
  city_id: z.coerce.number().int().positive('City is required'),
  project_type: z.enum(['residential', 'commercial', 'industrial']).optional().default('residential'),
  sub_category_ids: z
    .array(z.coerce.number().int().positive())
    .max(5, 'Select at most 5 sub-categories')
    .optional()
    .default([]),
  attributes: z.record(z.unknown()).optional().default({}),
  location: z.string().trim().min(5, 'Location must be at least 5 characters').max(500),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  place_id: z.string().trim().max(255).nullable().optional(),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  rera_number: z.string().trim().max(50).nullable().optional(),
  total_floors: z.coerce.number().int().min(1).max(200).nullable().optional(),
  amenities: z.string().trim().max(500).nullable().optional(),
  parking: z.string().trim().max(100).nullable().optional(),
});

export const updateBuilderProjectSchema = createBuilderProjectSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

export const unitInputSchema = z.object({
  unit_number: z.string().trim().min(1, 'Unit number is required').max(50),
  floor: z.string().trim().max(20).nullable().optional(),
  unit_type: z.string().trim().min(1, 'Unit type is required').max(50),
  area_sqft: z.coerce.number().min(100, 'Area must be at least 100 sqft').max(10000),
  price: z.coerce.number().positive('Price must be greater than 0'),
  status: z.enum(['available', 'on_hold', 'blocked']).default('available'),
});

export const bulkUnitsSchema = z.object({
  units: z.array(unitInputSchema).min(1, 'Add at least 1 unit').max(200),
});

export const updateUnitSchema = unitInputSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one unit field must be provided to update',
  });

export type ListBuilderProjectsQuery = z.infer<typeof listBuilderProjectsQuerySchema>;
export type CreateBuilderProjectInput = z.infer<typeof createBuilderProjectSchema>;
export type UpdateBuilderProjectInput = z.infer<typeof updateBuilderProjectSchema>;
export type UnitInput = z.infer<typeof unitInputSchema>;
export type BulkUnitsInput = z.infer<typeof bulkUnitsSchema>;
export type UpdateUnitInput = z.infer<typeof updateUnitSchema>;
