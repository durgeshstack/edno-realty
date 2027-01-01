import { z } from 'zod';
import {
  CCE_LEADS_DEFAULT_LIMIT,
  CCE_LEADS_MAX_LIMIT,
} from './cc-executive-leads.constants.js';

export const cceLeadsIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const cceLeadsListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.string().trim().optional().default('all'),
  sla: z.enum(['breached', 'at_risk', 'on_track', 'all']).optional().default('all'),
  followup_due: z
    .enum(['overdue', 'today', 'tomorrow', 'upcoming', 'none', 'all'])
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
    .max(CCE_LEADS_MAX_LIMIT)
    .optional()
    .default(CCE_LEADS_DEFAULT_LIMIT),
  sort_by: z
    .enum(['created_at', 'action_deadline', 'next_followup_at', 'status'])
    .optional()
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});
export type CceLeadsListQuery = z.infer<typeof cceLeadsListQuerySchema>;

export const cceLogCallSchema = z.object({
  outcome: z.enum(['connected', 'no_answer', 'busy', 'wrong_number']),
  sub_outcome: z
    .enum(['interested', 'not_interested', 'follow_up_needed', 'site_visit_requested', 'other'])
    .optional(),
  notes: z.string().trim().max(1000).optional().default(''),
  duration_seconds: z.coerce.number().int().positive().max(86400).optional(),
  next_followup_at: z.string().trim().optional(),
  followup_type: z.enum(['call', 'whatsapp', 'sms', 'email', 'meeting']).optional(),
});

export const cceStatusUpdateSchema = z.object({
  status: z.string().trim().min(2).max(50),
  reason: z.string().trim().max(500).optional(),
});

export const cceScheduleFollowupSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM time format'),
  type: z.enum(['call', 'whatsapp', 'sms', 'email', 'meeting']),
  notes: z.string().trim().max(1000).optional(),
});

export const cceEscalateSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export const cceTransferToSalesSchema = z.object({
  sales_executive_id: z.coerce.number().int().positive().nullable().optional(),
  reason: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const cceTransferToBuilderSchema = z.object({
  notes: z.string().trim().max(1000).optional(),
});

export const cceScheduleSiteVisitSchema = z.object({
  project_id: z.coerce.number().int().positive().optional(),
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  time: z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm format'),
  notes: z.string().trim().max(1000).optional(),
  sales_executive_id: z.coerce.number().int().positive().nullable().optional(),
});
