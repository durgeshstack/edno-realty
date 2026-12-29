import { z } from 'zod';

const optionalNullableString = (max: number) =>
  z.preprocess((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    }
    return val;
  }, z.string().max(max).nullable().optional());

const optionalNullableDateTime = z.preprocess((val) => {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  return val;
}, z.string().datetime({ offset: true }).or(z.string().min(10)).nullable().optional());

const optionalSafeUrl = z.preprocess((val) => {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return val;
}, z.string().max(1000).refine(
  (v) => v.startsWith('/') || v.startsWith('http://') || v.startsWith('https://') || v.startsWith('#'),
  'URL must start with /, #, http://, or https://',
).nullable().optional());

export const festivalPosterIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const festivalPosterFileIdParamSchema = z.object({
  fileId: z.string().trim().min(1).max(120),
});

export const festivalPosterDisplayTypeSchema = z.enum(['modal', 'banner', 'both']);

export const createFestivalPosterSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(150),
  subtitle: optionalNullableString(500),
  image_url: optionalSafeUrl,
  cta_label: optionalNullableString(60),
  cta_url: optionalSafeUrl,
  display_type: festivalPosterDisplayTypeSchema.default('modal'),
  is_active: z.boolean().default(false),
  starts_at: optionalNullableDateTime,
  ends_at: optionalNullableDateTime,
});

export const updateFestivalPosterSchema = createFestivalPosterSchema.partial();

export const toggleFestivalPosterSchema = z.object({
  is_active: z.boolean(),
});

export const listFestivalPostersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'active', 'inactive']).optional().default('all'),
});

export const generateFestivalPosterImageSchema = z.object({
  prompt: z.string().trim().min(5, 'Prompt must be at least 5 characters').max(500),
  title: z.string().trim().max(150).optional(),
});

export type CreateFestivalPosterInput = z.infer<typeof createFestivalPosterSchema>;
export type UpdateFestivalPosterInput = z.infer<typeof updateFestivalPosterSchema>;
export type ListFestivalPostersQuery = z.infer<typeof listFestivalPostersQuerySchema>;
export type GenerateFestivalPosterImageInput = z.infer<typeof generateFestivalPosterImageSchema>;
