import { z } from 'zod';
import {
  DASHBOARD_LEAD_SOURCES,
  DASHBOARD_MAX_DATE_RANGE_DAYS,
  diffCalendarDaysUtc,
  getCurrentMonthDateRange,
  type DashboardLeadSource,
} from '@real-estate/shared';

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
  .refine((val) => {
    const [y, m, d] = val.split('-').map(Number);
    const dt = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1));
    return (
      !Number.isNaN(dt.getTime()) &&
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === (m ?? 1) - 1 &&
      dt.getUTCDate() === d
    );
  }, 'Invalid calendar date');

function parsePositiveIdCsv(raw: unknown): number[] | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const text = Array.isArray(raw) ? raw.join(',') : String(raw);
  const parts = text
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return undefined;
  const ids = parts
    .map((p) => Number(p))
    .filter((n) => Number.isInteger(n) && n > 0);
  return ids.length > 0 ? Array.from(new Set(ids)) : undefined;
}

function parseSourceCsv(raw: unknown): DashboardLeadSource[] | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const text = Array.isArray(raw) ? raw.join(',') : String(raw);
  const parts = text
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? (Array.from(new Set(parts)) as DashboardLeadSource[]) : undefined;
}

const booleanQueryFlag = z
  .preprocess((val) => {
    if (val === undefined || val === null || val === '') return false;
    if (typeof val === 'boolean') return val;
    if (val === 'true' || val === '1') return true;
    if (val === 'false' || val === '0') return false;
    return val;
  }, z.boolean())
  .default(false);

export const superAdminDashboardQuerySchema = z
  .object({
    from: isoDateString.optional(),
    to: isoDateString.optional(),
    city_id: z.preprocess(parsePositiveIdCsv, z.array(z.number().int().positive()).optional()),
    builder_id: z.preprocess(parsePositiveIdCsv, z.array(z.number().int().positive()).optional()),
    project_id: z.preprocess(parsePositiveIdCsv, z.array(z.number().int().positive()).optional()),
    source: z.preprocess(parseSourceCsv, z.array(z.enum(DASHBOARD_LEAD_SOURCES)).optional()),
    bypass_cache: booleanQueryFlag,
    limit: z.coerce.number().int().min(1).max(50).optional(),
  })
  .transform((parsed) => {
    const defaults = getCurrentMonthDateRange();
    return {
      ...parsed,
      from: parsed.from ?? defaults.from,
      to: parsed.to ?? defaults.to,
    };
  })
  .superRefine((val, ctx) => {
    const span = diffCalendarDaysUtc(val.from, val.to);
    if (span < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['from'],
        message: 'Invalid date range: start date must be on or before end date',
      });
      return;
    }
    if (span > DASHBOARD_MAX_DATE_RANGE_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: `Date range cannot exceed 2 years (${DASHBOARD_MAX_DATE_RANGE_DAYS} days)`,
      });
    }
  });

export type SuperAdminDashboardQueryInput = z.infer<typeof superAdminDashboardQuerySchema>;

export const cityAdminDashboardQuerySchema = z
  .object({
    from: isoDateString.optional(),
    to: isoDateString.optional(),
    bypass_cache: booleanQueryFlag,
    limit: z.coerce.number().int().min(1).max(50).optional(),
  })
  .transform((parsed) => {
    const defaults = getCurrentMonthDateRange();
    return {
      ...parsed,
      from: parsed.from ?? defaults.from,
      to: parsed.to ?? defaults.to,
    };
  })
  .superRefine((val, ctx) => {
    const span = diffCalendarDaysUtc(val.from, val.to);
    if (span < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['from'],
        message: 'Invalid date range: start date must be on or before end date',
      });
      return;
    }
    if (span > DASHBOARD_MAX_DATE_RANGE_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to'],
        message: `Date range cannot exceed 2 years (${DASHBOARD_MAX_DATE_RANGE_DAYS} days)`,
      });
    }
  });

export type CityAdminDashboardQueryInput = z.infer<typeof cityAdminDashboardQuerySchema>;
