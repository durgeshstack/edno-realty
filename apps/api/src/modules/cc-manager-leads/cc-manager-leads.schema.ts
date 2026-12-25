import { z } from 'zod';
import { LEAD_STATUSES } from '@real-estate/shared';
import {
  CCM_LEADS_BULK_MAX,
  CCM_LEADS_DEFAULT_LIMIT,
  CCM_LEADS_MAX_LIMIT,
} from './cc-manager-leads.constants.js';

export const ccmLeadsIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const ccmLeadsListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.string().trim().optional().default('all'),
  assignment: z
    .enum(['unassigned', 'assigned_to_team', 'transferred', 'all'])
    .optional()
    .default('all'),
  assigned_to: z.coerce.number().int().positive().optional(),
  sla: z.enum(['breached', 'at_risk', 'on_track', 'all']).optional().default('all'),
  followup_due: z
    .enum(['overdue', 'today', 'tomorrow', 'upcoming', 'none', 'all'])
    .optional()
    .default('all'),
  source: z.string().trim().optional().default('all'),
  project_id: z.coerce.number().int().positive().optional(),
  date_from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  date_to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .max(CCM_LEADS_MAX_LIMIT)
    .optional()
    .default(CCM_LEADS_DEFAULT_LIMIT),
  sort_by: z
    .enum(['created_at', 'action_deadline', 'next_followup_at', 'status'])
    .optional()
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});

export type CcmLeadsListQuery = z.infer<typeof ccmLeadsListQuerySchema>;

export const ccmLeadAssignSchema = z.object({
  assigned_to: z.coerce.number().int().positive(),
  reason: z.string().trim().max(500).optional(),
});

export const ccmLeadReassignSchema = z.object({
  assigned_to: z.coerce.number().int().positive(),
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export const ccmLeadBulkAssignSchema = z.object({
  lead_ids: z
    .array(z.coerce.number().int().positive())
    .min(1, 'Select at least one lead')
    .max(CCM_LEADS_BULK_MAX, `Maximum ${CCM_LEADS_BULK_MAX} leads per bulk assign`),
  assigned_to: z.coerce.number().int().positive(),
  reason: z.string().trim().max(500).optional(),
});

export const ccmLeadStatusOverrideSchema = z.object({
  status: z.enum(LEAD_STATUSES),
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});

export const ccmLeadTransferToSalesSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
  notes: z.string().trim().max(1000).optional(),
});

export const ccmLeadEscalateSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});
