import { z } from 'zod';
import { CCM_TEAM_DEFAULT_LIMIT, CCM_TEAM_MAX_LIMIT } from './cc-manager-team.constants.js';

export const ccmExecutiveIdParamSchema = z.object({
  executiveId: z.coerce.number().int().positive(),
});

export const ccmTeamListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['active', 'inactive', 'suspended', 'all']).optional().default('all'),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sort_by: z.enum(['name', 'active_leads', 'conversions', 'sla_breaches']).optional().default('name'),
  sort_order: z.enum(['asc', 'desc']).optional().default('asc'),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(CCM_TEAM_MAX_LIMIT).optional().default(CCM_TEAM_DEFAULT_LIMIT),
});
export type CcmTeamListQuery = z.infer<typeof ccmTeamListQuerySchema>;

export const ccmTeamPeriodQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const ccmTeamDropdownQuerySchema = z.object({
  exclude_id: z.coerce.number().int().positive().optional(),
});

export const ccmExecutiveCallsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(CCM_TEAM_MAX_LIMIT).optional().default(CCM_TEAM_DEFAULT_LIMIT),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  search: z.string().trim().max(120).optional(),
  lead_id: z.coerce.number().int().positive().optional(),
  outcome: z.string().trim().max(80).optional(),
});
export type CcmExecutiveCallsQuery = z.infer<typeof ccmExecutiveCallsQuerySchema>;

export const ccmExecutiveFollowupsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(CCM_TEAM_MAX_LIMIT).optional().default(CCM_TEAM_DEFAULT_LIMIT),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  search: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'completed', 'pending', 'overdue']).optional().default('all'),
});
export type CcmExecutiveFollowupsQuery = z.infer<typeof ccmExecutiveFollowupsQuerySchema>;

export const ccmReassignAllLeadsSchema = z.object({
  target_executive_id: z.coerce.number().int().positive(),
  reason: z
    .string()
    .trim()
    .min(10, 'Reason must be at least 10 characters')
    .max(500, 'Reason cannot exceed 500 characters'),
});
