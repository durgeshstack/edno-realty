import { z } from 'zod';
import {
  SE_SV_DEFAULT_LIMIT,
  SE_SV_MAX_LIMIT,
} from './sales-executive-site-visits.constants.js';

export const seSvIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const seSvListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['scheduled', 'completed', 'cancelled', 'no_show', 'all']).optional().default('all'),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  project_id: z.coerce.number().int().positive().optional(),
  reschedule_count: z.enum(['all', '0', '1-2', '3-5']).optional().default('all'),
  preset: z
    .enum(['today', 'upcoming_7_days', 'all', 'completed', 'cancelled'])
    .optional()
    .default('all'),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .max(SE_SV_MAX_LIMIT)
    .optional()
    .default(SE_SV_DEFAULT_LIMIT),
  sort_by: z
    .enum(['scheduled_date', 'scheduled_time', 'created_at'])
    .optional()
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});
export type SeSvListQuery = z.infer<typeof seSvListQuerySchema>;

export const seSvCalendarQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM format')
    .optional(),
});

export const seSvLeadSearchQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  limit: z.coerce.number().int().positive().max(20).optional().default(20),
});

export const seSvCreateSchema = z.object({
  lead_id: z.coerce.number().int().positive(),
  project_id: z.coerce.number().int().positive().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  notes: z.string().trim().max(1000).optional(),
});

export const seSvCompleteSchema = z.object({
  outcome: z.enum(['liked_property', 'interested', 'not_interested', 'no_show', 'other']),
  feedback: z.string().trim().min(10, 'Feedback must be at least 10 characters').max(1000),
  next_step: z.enum(['create_booking', 'schedule_followup', 'no_action']),
});

export const seSvRescheduleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  reason: z.string().trim().min(10, 'Reason must be at least 10 characters').max(500),
});

export const seSvCancelSchema = z.object({
  reason: z.string().trim().min(10, 'Reason must be at least 10 characters').max(500),
});
