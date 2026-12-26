import { z } from 'zod';
import { indianMobileSchema } from './common.js';
import { isoDateSchema } from './commission.js';

export const settingCategorySchema = z.enum([
  'company',
  'tax',
  'business',
  'numbering',
  'notifications',
  'system',
  'integrations',
  'features',
]);

export const settingValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
  z.null(),
]);

export const updateCategorySettingsSchema = z.object({
  settings: z.record(z.string().min(1), settingValueSchema),
  confirmed: z.boolean().default(false),
});

export const updateSingleSettingSchema = z.object({
  value: settingValueSchema,
  confirmed: z.boolean().default(false),
});

export const updateNotificationTemplateSchema = z.object({
  subject: z.string().trim().max(200).nullable().optional(),
  body: z.string().trim().min(5, 'Template body is required (min 5 chars)').max(10000),
  is_active: z.boolean().optional(),
});

export const previewNotificationTemplateSchema = z.object({
  sample_data: z.record(z.string(), z.string()).default({}),
});

export const testEmailIntegrationSchema = z.object({
  to_email: z.string().trim().email('Valid recipient email is required.'),
});

export const testSmsIntegrationSchema = z.object({
  to_mobile: indianMobileSchema,
});

export const settingsHistoryQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(50).optional(),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type UpdateCategorySettingsInput = z.input<typeof updateCategorySettingsSchema>;
export type UpdateSingleSettingInput = z.input<typeof updateSingleSettingSchema>;
export type UpdateNotificationTemplateInput = z.input<typeof updateNotificationTemplateSchema>;
