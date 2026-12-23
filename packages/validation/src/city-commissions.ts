import { z } from 'zod';

export const cityCommissionRulesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  project_id: z.coerce.number().int().positive().optional(),
  partner_category: z.enum(['professional', 'individual', 'any', 'all']).optional().default('all'),
  evaluation_period: z.enum(['monthly', 'quarterly', 'all']).optional().default('all'),
  status: z.enum(['active', 'inactive', 'expired', 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const cityBuilderCommissionsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  builder_id: z.coerce.number().int().positive().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  status: z.enum(['pending', 'partial', 'received', 'reversed', 'all']).optional().default('all'),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const cityPartnerCommissionsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  partner_id: z.coerce.number().int().positive().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  status: z
    .enum(['calculated', 'payable', 'paid', 'reversed', 'clawback_pending', 'all'])
    .optional()
    .default('all'),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const cityTrueUpsQuerySchema = z.object({
  partner_id: z.coerce.number().int().positive().optional(),
  project_id: z.coerce.number().int().positive().optional(),
  period_year: z.coerce.number().int().min(2020).max(2100).optional(),
  period_quarter: z.coerce.number().int().min(1).max(4).optional(),
  status: z.enum(['calculated', 'paid', 'reversed', 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const cityCampaignBonusesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  project_id: z.coerce.number().int().positive().optional(),
  bonus_type: z.enum(['flat', 'extra_percent', 'all']).optional().default('all'),
  applicability: z.enum(['per_booking', 'once_per_partner', 'all']).optional().default('all'),
  is_active: z.enum(['true', 'false', 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});
