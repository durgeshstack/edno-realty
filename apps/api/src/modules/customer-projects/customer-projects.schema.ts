import { z } from 'zod';
import {
  DEFAULT_SIMILAR_LIMIT,
  DEFAULT_UNITS_LIMIT,
  MAX_SIMILAR_LIMIT,
  MAX_UNITS_LIMIT,
  SORT_ORDERS,
  UNIT_SORT_FIELDS,
} from './customer-projects.constants.js';

export const projectIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const projectIdOrSlugParamSchema = z.object({
  idOrSlug: z.string().trim().min(1).max(220),
});

const optionalCoord = (min: number, max: number) =>
  z.preprocess((val) => {
    if (val === undefined || val === null || val === '') return undefined;
    return val;
  }, z.coerce.number().finite().min(min).max(max).optional());

export const projectDetailQuerySchema = z.object({
  lat: optionalCoord(-90, 90),
  lng: optionalCoord(-180, 180),
});

export const projectUnitsQuerySchema = z.object({
  unit_type: z.preprocess((val) => {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim();
    if (!trimmed || trimmed.toLowerCase() === 'all') return undefined;
    return trimmed;
  }, z.string().max(80).optional()),
  bhk: z.preprocess((val) => {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim();
    if (!trimmed || trimmed.toLowerCase() === 'all') return undefined;
    return trimmed;
  }, z.enum(['1', '2', '3', '4+']).optional()),
  sort_by: z.preprocess((val) => {
    if (typeof val !== 'string' || !val.trim()) return 'unit_number';
    return val.trim().toLowerCase();
  }, z.enum(UNIT_SORT_FIELDS).default('unit_number')),
  sort_order: z.preprocess((val) => {
    if (typeof val !== 'string' || !val.trim()) return 'asc';
    return val.trim().toLowerCase();
  }, z.enum(SORT_ORDERS).default('asc')),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_UNITS_LIMIT).default(DEFAULT_UNITS_LIMIT),
});

export type ProjectUnitsQuery = z.infer<typeof projectUnitsQuerySchema>;

export const projectSimilarQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_SIMILAR_LIMIT).default(DEFAULT_SIMILAR_LIMIT),
});
