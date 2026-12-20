import { z } from 'zod';
import {
  DEFAULT_REPORT_PAGE_SIZE,
  MAX_REPORT_PAGE_SIZE,
  REPORT_CATALOG,
  validateReportDateRange,
  type ReportCode,
} from '@real-estate/shared';
import { isoDateSchema } from './commission.js';

const REPORT_CODES = REPORT_CATALOG.map((r) => r.code) as [ReportCode, ...ReportCode[]];

export const reportCodeSchema = z.enum(REPORT_CODES);

export const reportExportFormatSchema = z.enum(['pdf', 'excel']);

const multiIdSchema = z
  .union([z.string(), z.array(z.number().int().positive())])
  .optional()
  .transform((val) => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    return val
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
  });

const multiStringSchema = z
  .union([z.string(), z.array(z.string().trim().min(1))])
  .optional()
  .transform((val) => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  });

export const reportQuerySchema = z
  .object({
    from: isoDateSchema,
    to: isoDateSchema,
    city_id: multiIdSchema,
    builder_id: multiIdSchema,
    project_id: multiIdSchema,
    partner_id: multiIdSchema,
    employee_id: multiIdSchema,
    cities: multiIdSchema,
    source: multiStringSchema,
    campaign: z.string().trim().max(100).optional(),
    status: multiStringSchema,
    category: z.string().trim().max(60).optional(),
    role: z.string().trim().max(60).optional(),
    severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
    type: z.string().trim().max(60).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_REPORT_PAGE_SIZE).default(DEFAULT_REPORT_PAGE_SIZE),
    sort_by: z.string().trim().max(60).optional(),
    sort_order: z.enum(['asc', 'desc']).default('desc'),
  })
  .superRefine((data, ctx) => {
    const check = validateReportDateRange(data.from, data.to);
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: check.error ?? 'Invalid date range.',
      });
    }
  });

export const reportExportQuerySchema = reportQuerySchema.and(
  z.object({
    format: reportExportFormatSchema,
  }),
);

export const savedFilterConfigSchema = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  preset: z.string().trim().max(40).optional(),
  city_id: z.array(z.number().int().positive()).optional(),
  builder_id: z.array(z.number().int().positive()).optional(),
  project_id: z.array(z.number().int().positive()).optional(),
  partner_id: z.array(z.number().int().positive()).optional(),
  employee_id: z.array(z.number().int().positive()).optional(),
  cities: z.array(z.number().int().positive()).optional(),
  source: z.array(z.string().trim().min(1)).optional(),
  status: z.array(z.string().trim().min(1)).optional(),
  category: z.string().trim().max(60).optional(),
  role: z.string().trim().max(60).optional(),
  severity: z.string().trim().max(40).optional(),
  type: z.string().trim().max(60).optional(),
});

export const createSavedReportFilterSchema = z.object({
  report_code: reportCodeSchema,
  filter_name: z.string().trim().min(2, 'Filter name is required (min 2 chars)').max(100),
  filter_config: savedFilterConfigSchema,
  is_default: z.boolean().default(false),
});

export const updateSavedReportFilterSchema = z
  .object({
    filter_name: z.string().trim().min(2).max(100).optional(),
    filter_config: savedFilterConfigSchema.optional(),
    is_default: z.boolean().optional(),
  })
  .strict();

export const reportExportHistoryQuerySchema = z.object({
  report_code: reportCodeSchema.optional(),
  user_id: z.coerce.number().int().positive().optional(),
  format: z.enum(['pdf', 'excel', 'all']).default('all'),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_REPORT_PAGE_SIZE).default(DEFAULT_REPORT_PAGE_SIZE),
});

export type ReportQueryInput = z.input<typeof reportQuerySchema>;
export type CreateSavedReportFilterInput = z.input<typeof createSavedReportFilterSchema>;
export type UpdateSavedReportFilterInput = z.input<typeof updateSavedReportFilterSchema>;
export type ReportExportHistoryQueryInput = z.input<typeof reportExportHistoryQuerySchema>;
