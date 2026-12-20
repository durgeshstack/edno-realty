import { z } from 'zod';
import { AUDIT_DEFAULT_PAGE_SIZE, AUDIT_MAX_PAGE_SIZE } from '@real-estate/shared';
import { isoDateSchema } from './commission.js';

export const auditUserTypeSchema = z.enum(['user', 'builder', 'partner', 'customer', 'system']);

export const auditLogQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional(),
  user_type: z.enum(['user', 'builder', 'partner', 'customer', 'system', 'all']).default('all'),
  user_id: z.coerce.number().int().positive().optional(),
  entity_type: z.string().trim().max(50).optional(),
  entity_id: z.coerce.number().int().positive().optional(),
  action: z.string().trim().max(50).optional(),
  ip_address: z.string().trim().max(45).optional(),
  impersonation_only: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(AUDIT_MAX_PAGE_SIZE).default(AUDIT_DEFAULT_PAGE_SIZE),
  sort_by: z.enum(['created_at', 'action']).default('created_at'),
  sort_order: z.enum(['asc', 'desc']).default('desc'),
});

// Phase 1: Audit exports are Excel-only per Q6 / BR-16
export const auditExportQuerySchema = auditLogQuerySchema.extend({
  format: z.literal('excel').default('excel'),
});

export const loginHistoryQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  user_type: z.enum(['user', 'builder', 'partner', 'customer', 'all']).default('all'),
  user_id: z.coerce.number().int().positive().optional(),
  status: z.enum(['success', 'failed', 'all']).default('all'),
  failure_reason: z.string().trim().max(100).optional(),
  date_from: isoDateSchema.optional(),
  date_to: isoDateSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(AUDIT_MAX_PAGE_SIZE).default(AUDIT_DEFAULT_PAGE_SIZE),
});

export const logAuditInputSchema = z.object({
  user_type: auditUserTypeSchema,
  user_id: z.number().int().positive().nullable().optional(),
  entity_type: z.string().trim().min(1).max(50),
  entity_id: z.number().int().min(0),
  entity_label: z.string().trim().max(150).nullable().optional(),
  city_id: z.number().int().positive().nullable().optional(),
  action: z.string().trim().min(1).max(50),
  old_value: z.record(z.string(), z.unknown()).nullable().optional(),
  new_value: z.record(z.string(), z.unknown()).nullable().optional(),
  ip_address: z.string().trim().max(45).nullable().optional(),
  user_agent: z.string().trim().max(500).nullable().optional(),
  impersonator_id: z.number().int().positive().nullable().optional(),
});

export type AuditLogQueryInput = z.input<typeof auditLogQuerySchema>;
export type LoginHistoryQueryInput = z.input<typeof loginHistoryQuerySchema>;
export type LogAuditInput = z.input<typeof logAuditInputSchema>;
