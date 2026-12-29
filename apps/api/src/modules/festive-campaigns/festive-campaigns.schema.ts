import { z } from 'zod';

export const festiveThemeKeySchema = z.enum([
  'none',
  'diwali',
  'holi',
  'republic_day',
  'independence_day',
  'eid',
  'christmas',
  'new_year',
  'custom',
]);

export const festiveLogoVariantSchema = z.enum([
  'default',
  'diwali_deepak',
  'holi_colors',
  'tricolor',
  'christmas',
  'new_year',
  'custom_image',
]);

export const festiveBannerPlacementSchema = z.enum(['top_ribbon', 'hero_badge', 'promo_card']);

const optionalNullableStr = (max: number) =>
  z.preprocess((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const t = val.trim();
      return t.length > 0 ? t : null;
    }
    return val;
  }, z.string().max(max).nullable().optional());

const optionalSafeUrl = z.preprocess((val) => {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === 'string') {
    const t = val.trim();
    return t.length > 0 ? t : null;
  }
  return val;
}, z
  .string()
  .max(1000)
  .refine(
    (v) =>
      v.startsWith('/') ||
      v.startsWith('#') ||
      v.startsWith('http://') ||
      v.startsWith('https://'),
    'URL must start with /, #, http://, or https://',
  )
  .nullable()
  .optional());

const optionalHexColor = z.preprocess((val) => {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === 'string') {
    const t = val.trim();
    return t.length > 0 ? t : null;
  }
  return val;
}, z
  .string()
  .regex(/^#[0-9a-fA-F]{3,8}$/, 'Accent color must be a valid hex code (e.g. #F59E0B)')
  .nullable()
  .optional());

export const campaignIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const campaignFileIdParamSchema = z.object({
  fileId: z.string().trim().min(1).max(120),
});

export const createFestiveCampaignSchema = z.object({
  name: z.string().trim().min(2, 'Campaign name is required').max(160),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(160)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens')
    .optional(),
  theme_key: festiveThemeKeySchema.default('none'),
  logo_variant: festiveLogoVariantSchema.default('default'),
  custom_logo_url: optionalSafeUrl,
  banner_enabled: z.boolean().default(true),
  banner_placement: festiveBannerPlacementSchema.default('top_ribbon'),
  banner_headline: optionalNullableStr(200),
  banner_subtext: optionalNullableStr(500),
  banner_image_url: optionalSafeUrl,
  mobile_image_url: optionalSafeUrl,
  cta_label: optionalNullableStr(60),
  cta_url: optionalSafeUrl,
  accent_color: optionalHexColor,
  is_dismissible: z.boolean().default(true),
  starts_at: z.string().min(10, 'Start date/time is required'),
  ends_at: z.string().min(10, 'End date/time is required'),
  priority: z.coerce.number().int().min(0).max(1000).default(0),
  is_active: z.boolean().default(false),
});

export const updateFestiveCampaignSchema = createFestiveCampaignSchema.partial();

export const generateAiAssetSchema = z.object({
  prompt: z.string().trim().min(5, 'Prompt must be at least 5 characters').max(500),
  kind: z.enum(['banner', 'logo']).default('banner'),
  theme_key: festiveThemeKeySchema.optional(),
});

export type CreateFestiveCampaignInput = z.infer<typeof createFestiveCampaignSchema>;
export type UpdateFestiveCampaignInput = z.infer<typeof updateFestiveCampaignSchema>;
export type GenerateAiAssetInput = z.infer<typeof generateAiAssetSchema>;
