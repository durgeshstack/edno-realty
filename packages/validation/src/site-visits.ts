import { z } from 'zod';
import { SITE_VISIT_STATUSES } from '@real-estate/shared';

const optionalFeedbackPresence = z.preprocess((v) => {
  if (v === undefined || v === null || v === '' || v === 'all') return 'all';
  if (v === true || v === 'true' || v === '1') return 'true';
  if (v === false || v === 'false' || v === '0') return 'false';
  return v;
}, z.enum(['true', 'false', 'all']).optional().default('all'));

export const siteVisitListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum([...SITE_VISIT_STATUSES, 'all']).optional().default('all'),
  project_id: z.coerce.number().int().positive().optional(),
  assigned_to: z.coerce.number().int().positive().optional(),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date_from (YYYY-MM-DD)').optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date_to (YYYY-MM-DD)').optional(),
  feedback_present: optionalFeedbackPresence,
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort_by: z.enum(['scheduled_date', 'created_at', 'status']).optional().default('scheduled_date'),
  sort_order: z.enum(['asc', 'desc']).optional().default('asc'),
});

export type SiteVisitListQueryInput = z.infer<typeof siteVisitListQuerySchema>;

export const siteVisitCalendarQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
  project_id: z.coerce.number().int().positive().optional(),
  assigned_to: z.coerce.number().int().positive().optional(),
  view: z.enum(['month', 'week']).optional().default('month'),
});

export type SiteVisitCalendarQueryInput = z.infer<typeof siteVisitCalendarQuerySchema>;

export const cancelSiteVisitSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export type CancelSiteVisitInput = z.infer<typeof cancelSiteVisitSchema>;

export const reassignSiteVisitSchema = z.object({
  new_executive_id: z.coerce.number().int().positive('Sales executive is required'),
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export type ReassignSiteVisitInput = z.infer<typeof reassignSiteVisitSchema>;

export const rescheduleSiteVisitSchema = z.object({
  new_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid date (YYYY-MM-DD) is required'),
  new_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Valid time (HH:MM) is required')
    .optional(),
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export type RescheduleSiteVisitInput = z.infer<typeof rescheduleSiteVisitSchema>;
