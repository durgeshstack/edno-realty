import { z } from 'zod';
import {
  SE_LEADS_DEFAULT_LIMIT,
  SE_LEADS_MAX_LIMIT,
} from './sales-executive-leads.constants.js';

export const seIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const seLeadSvParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  svId: z.coerce.number().int().positive(),
});

export const seLeadBookingParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  bookingId: z.coerce.number().int().positive(),
});

export const seLeadsListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.string().trim().optional().default('all'),
  sla: z.enum(['breached', 'at_risk', 'on_track', 'all']).optional().default('all'),
  followup_due: z.enum(['overdue', 'today', 'upcoming', 'none', 'all']).optional().default('all'),
  site_visit_status: z.enum(['scheduled', 'completed', 'none', 'all']).optional().default('all'),
  booking_status: z
    .enum(['pending', 'builder_confirmed', 'crm_verified', 'confirmed', 'none', 'all'])
    .optional()
    .default('all'),
  source: z.string().trim().optional().default('all'),
  project_id: z.coerce.number().int().positive().optional(),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .max(SE_LEADS_MAX_LIMIT)
    .optional()
    .default(SE_LEADS_DEFAULT_LIMIT),
  sort_by: z
    .enum(['created_at', 'action_deadline', 'next_followup_at', 'next_site_visit_date', 'status'])
    .optional()
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});
export type SeLeadsListQuery = z.infer<typeof seLeadsListQuerySchema>;

export const seLogCallSchema = z.object({
  outcome: z.enum(['connected', 'no_answer', 'busy', 'wrong_number']),
  sub_outcome: z
    .enum(['interested', 'ready_for_booking', 'not_interested', 'follow_up_needed', 'other'])
    .optional(),
  notes: z.string().trim().max(1000).optional().default(''),
  duration_seconds: z.coerce.number().int().positive().max(86400).optional(),
  next_followup_at: z.string().trim().optional(),
  followup_type: z.enum(['call', 'whatsapp', 'sms', 'email', 'meeting']).optional(),
});

export const seStatusUpdateSchema = z.object({
  status: z.string().trim().min(2).max(50),
  reason: z.string().trim().max(500).optional(),
});

export const seScheduleFollowupSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  type: z.enum(['call', 'whatsapp', 'sms', 'email', 'meeting']),
  notes: z.string().trim().max(1000).optional(),
});

export const seScheduleSiteVisitSchema = z.object({
  project_id: z.coerce.number().int().positive().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  notes: z.string().trim().max(1000).optional(),
});

export const seCompleteSiteVisitDetailSchema = z.object({
  outcome: z.enum(['liked_property', 'interested', 'not_interested', 'no_show', 'other']),
  feedback: z.string().trim().min(10, 'Feedback must be at least 10 characters').max(1000),
  next_step: z.enum(['create_booking', 'schedule_followup', 'no_action']),
});

export const seRescheduleSiteVisitSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format'),
  reason: z.string().trim().min(10, 'Reason must be at least 10 characters').max(500),
});

export const seCreateBookingSchema = z.object({
  unit_id: z.coerce.number().int().positive(),
  booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  booking_amount: z.coerce.number().positive('Booking amount must be greater than 0'),
  total_value: z.coerce.number().positive('Total value must be greater than 0'),
  agreement_value: z.coerce.number().positive().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const seEditBookingSchema = z.object({
  booking_amount: z.coerce.number().positive('Booking amount must be greater than 0').optional(),
  agreement_value: z.coerce.number().positive('Agreement value must be greater than 0').optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const seEscalateSchema = z.object({
  reason: z.string().trim().min(10, 'Reason must be at least 10 characters').max(500),
});
