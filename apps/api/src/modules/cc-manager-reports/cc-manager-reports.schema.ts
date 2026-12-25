import { z } from 'zod';
import { CCM_REPORTS_DEFAULT_LIMIT, CCM_REPORTS_MAX_LIMIT } from './cc-manager-reports.constants.js';

export const ccmReportCodeParamSchema = z.object({
  reportCode: z.string().trim().min(2).max(60),
});

export const ccmReportQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  executive_id: z.coerce.number().int().positive().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  status: z.string().trim().optional().default('all'),
  source: z.string().trim().optional().default('all'),
  sla: z.enum(['breached', 'at_risk', 'on_track', 'all']).optional().default('all'),
  followup_due: z
    .enum(['overdue', 'today', 'upcoming', 'none', 'all'])
    .optional()
    .default('all'),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .max(CCM_REPORTS_MAX_LIMIT)
    .optional()
    .default(CCM_REPORTS_DEFAULT_LIMIT),
  sort_by: z.string().trim().max(60).optional(),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  bypass_cache: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  format: z.string().trim().optional().default('excel'),
});

export type CcmReportQuery = z.infer<typeof ccmReportQuerySchema>;
