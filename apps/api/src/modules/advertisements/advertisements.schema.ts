import { z } from 'zod';

const optionalSafeUrl = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (val) => {
      if (!val) return true;
      if (val.startsWith('/')) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Must be a valid http(s) URL or relative path starting with /' },
  )
  .nullable()
  .optional();

export const advertisementSlideInputSchema = z.object({
  image_url: z.string().trim().min(1, 'Slide image URL is required').max(1000),
  caption: z.string().trim().max(200).nullable().optional(),
  cta_label: z.string().trim().max(60).nullable().optional(),
  cta_url: optionalSafeUrl,
  sort_order: z.coerce.number().int().min(0).max(999).optional().default(0),
});

export const adIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const adFileIdParamSchema = z.object({
  fileId: z.string().uuid(),
});

export const publicActiveAdsQuerySchema = z.object({
  city_id: z.coerce.number().int().positive().optional(),
});

export const listAdminAdsQuerySchema = z.object({
  status: z.enum(['all', 'draft', 'pending_approval', 'approved', 'rejected']).optional().default('all'),
  ad_type: z.enum(['all', 'carousel', 'video']).optional().default('all'),
  builder_id: z.coerce.number().int().positive().optional(),
  city_id: z.coerce.number().int().positive().optional(),
});

export const createBuilderAdSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(180),
  subtitle: z.string().trim().max(500).nullable().optional(),
  ad_type: z.enum(['carousel', 'video']),
  project_id: z.coerce.number().int().positive().nullable().optional(),
  city_id: z.coerce.number().int().positive().nullable().optional(),
  cta_label: z.string().trim().max(60).nullable().optional(),
  cta_url: optionalSafeUrl,
  video_url: optionalSafeUrl,
  video_poster_url: optionalSafeUrl,
  starts_at: z.string().trim().nullable().optional(),
  ends_at: z.string().trim().nullable().optional(),
  slides: z.array(advertisementSlideInputSchema).max(12).optional().default([]),
  submit_now: z.boolean().optional().default(false),
});

export const updateBuilderAdSchema = createBuilderAdSchema.partial().extend({
  is_active: z.boolean().optional(),
});

export const createAdminAdSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(180),
  subtitle: z.string().trim().max(500).nullable().optional(),
  ad_type: z.enum(['carousel', 'video']),
  builder_id: z.coerce.number().int().positive().nullable().optional(),
  project_id: z.coerce.number().int().positive().nullable().optional(),
  city_id: z.coerce.number().int().positive().nullable().optional(),
  cta_label: z.string().trim().max(60).nullable().optional(),
  cta_url: optionalSafeUrl,
  video_url: optionalSafeUrl,
  video_poster_url: optionalSafeUrl,
  priority: z.coerce.number().int().min(-100).max(1000).optional().default(0),
  is_active: z.boolean().optional().default(true),
  starts_at: z.string().trim().nullable().optional(),
  ends_at: z.string().trim().nullable().optional(),
  slides: z.array(advertisementSlideInputSchema).max(12).optional().default([]),
});

export const updateAdminAdSchema = createAdminAdSchema.partial().extend({
  status: z.enum(['draft', 'pending_approval', 'approved', 'rejected']).optional(),
});

export const rejectAdSchema = z.object({
  reason: z.string().trim().min(5, 'Please provide a rejection reason (at least 5 characters).').max(500),
});

export const toggleAdActiveSchema = z.object({
  is_active: z.boolean(),
});

export type CreateBuilderAdInput = z.infer<typeof createBuilderAdSchema>;
export type UpdateBuilderAdInput = z.infer<typeof updateBuilderAdSchema>;
export type CreateAdminAdInput = z.infer<typeof createAdminAdSchema>;
export type UpdateAdminAdInput = z.infer<typeof updateAdminAdSchema>;
export type SlideInput = z.infer<typeof advertisementSlideInputSchema>;
export type ListAdminAdsQuery = z.infer<typeof listAdminAdsQuerySchema>;
