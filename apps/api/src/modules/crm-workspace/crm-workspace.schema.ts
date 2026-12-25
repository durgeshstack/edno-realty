import { z } from 'zod';
import { LEAD_STATUSES } from '@real-estate/shared';

export const crmIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const crmTeamQuerySchema = z.object({
  queue: z.enum(['call_center', 'sales']).optional(),
});

export const crmManagerFiltersSchema = z.object({
  days: z.coerce.number().int().min(1).max(365).optional().default(30),
  project_id: z.coerce.number().int().positive().optional(),
  builder_id: z.coerce.number().int().positive().optional(),
  source: z.string().trim().max(50).optional(),
  exec_id: z.coerce.number().int().positive().optional(),
});

export const crmLeadStatusSchema = z.object({
  status: z.enum(LEAD_STATUSES),
  notes: z.string().trim().max(1000).optional(),
});

export const crmCommunicationSchema = z.object({
  channel: z.enum(['call', 'whatsapp', 'sms', 'email', 'note']),
  direction: z.enum(['inbound', 'outbound', 'internal']).optional().default('outbound'),
  outcome: z.string().trim().max(60).optional(),
  content: z.string().trim().min(1).max(2000),
  duration: z.coerce.number().int().nonnegative().max(86400).optional(),
  next_followup_at: z.string().trim().optional(),
});

export const crmHandoffSchema = z.object({
  sales_exec_id: z.coerce.number().int().positive(),
  notes: z.string().trim().max(1000).optional(),
});

export const crmAssignSchema = z.object({
  assigned_to: z.coerce.number().int().positive(),
  reason: z.string().trim().min(2).max(200),
  notes: z.string().trim().min(2).max(1000),
});

export const crmSiteVisitStatusSchema = z.object({
  status: z.enum(['requested', 'scheduled', 'completed', 'cancelled', 'no_show']),
  feedback: z.string().trim().max(1500).optional(),
});

export const crmCreateBookingSchema = z.object({
  lead_id: z.coerce.number().int().positive(),
  unit_id: z.coerce.number().int().positive(),
  booking_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  booking_amount: z.coerce.number().nonnegative(),
  agreement_value: z.coerce.number().nonnegative(),
  notes: z.string().trim().max(2000).optional().default(''),
});

export const crmVerifyBookingSchema = z.object({
  notes: z.string().trim().max(1000).optional(),
});
