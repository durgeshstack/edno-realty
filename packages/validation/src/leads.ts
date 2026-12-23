import { z } from 'zod';
import {
  LEAD_ASSIGNMENT_QUEUES,
  LEAD_DUPLICATE_RESOLVE_ACTIONS,
  LEAD_DUPLICATE_STATUSES,
  LEAD_MANUAL_BLOCKED_STATUSES,
  LEAD_REASON_REQUIRED_STATUSES,
  LEAD_SOURCES,
  LEAD_STATUSES,
} from '@real-estate/shared';

const optionalBooleanFromQuery = z.preprocess((v) => {
  if (v === undefined || v === null || v === '') return undefined;
  if (v === true || v === 'true' || v === '1') return true;
  if (v === false || v === 'false' || v === '0') return false;
  return v;
}, z.boolean().optional());

export const leadListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum([...LEAD_STATUSES, 'all']).optional().default('all'),
  source: z.enum([...LEAD_SOURCES, 'all']).optional().default('all'),
  project_id: z.coerce.number().int().positive().optional(),
  assigned_to: z.coerce.number().int().positive().optional(),
  partner_id: z.coerce.number().int().positive().optional(),
  sla_breached: optionalBooleanFromQuery,
  duplicate_status: z.enum([...LEAD_DUPLICATE_STATUSES, 'all']).optional().default('all'),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date_from (YYYY-MM-DD)').optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date_to (YYYY-MM-DD)').optional(),
  show_terminal: z
    .preprocess((v) => v === true || v === 'true' || v === '1', z.boolean())
    .optional()
    .default(false),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort_by: z.enum(['created_at', 'status', 'lead_code']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});

export type LeadListQueryInput = z.infer<typeof leadListQuerySchema>;

export const leadDuplicateQueueQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date_from (YYYY-MM-DD)').optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date_to (YYYY-MM-DD)').optional(),
});

export type LeadDuplicateQueueQueryInput = z.infer<typeof leadDuplicateQueueQuerySchema>;

export const leadTimelineQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

export type LeadTimelineQueryInput = z.infer<typeof leadTimelineQuerySchema>;

export const assignLeadSchema = z.object({
  assigned_to: z.coerce.number().int().positive('Employee is required'),
  assignment_queue: z.enum(LEAD_ASSIGNMENT_QUEUES).optional().default('call_center'),
  reason: z.string().trim().max(500).optional(),
});

export type AssignLeadInput = z.infer<typeof assignLeadSchema>;

export const changeLeadStatusSchema = z
  .object({
    status: z.enum(LEAD_STATUSES),
    reason: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if ((LEAD_MANUAL_BLOCKED_STATUSES as readonly string[]).includes(data.status)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['status'],
        message: 'Booking statuses are managed automatically by the booking workflow',
      });
    }
    if ((LEAD_REASON_REQUIRED_STATUSES as readonly string[]).includes(data.status)) {
      const len = data.reason?.trim().length ?? 0;
      if (len < 10 || len > 500) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['reason'],
          message: 'Reason (10–500 characters) is required for terminal statuses',
        });
      }
    }
  });

export type ChangeLeadStatusInput = z.infer<typeof changeLeadStatusSchema>;

export const transferLeadSchema = z.object({
  to_employee_id: z.coerce.number().int().positive('Target employee is required'),
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export type TransferLeadInput = z.infer<typeof transferLeadSchema>;

export const resolveLeadDuplicateSchema = z.object({
  action: z.enum(LEAD_DUPLICATE_RESOLVE_ACTIONS),
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export type ResolveLeadDuplicateInput = z.infer<typeof resolveLeadDuplicateSchema>;
