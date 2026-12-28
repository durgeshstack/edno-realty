import { z } from 'zod';
import {
  DISCOVERY_DEFAULT_LIMIT,
  DISCOVERY_MAX_LIMIT,
  type DiscoveryRadiusKm,
  DISCOVERY_SORT_OPTIONS,
} from './customer-discovery.constants.js';

const optionalPositiveInt = z.preprocess((val) => {
  if (val === undefined || val === null || val === '' || val === 'all') return undefined;
  return val;
}, z.coerce.number().int().positive().optional());

const optionalFiniteNumber = (min: number, max: number) =>
  z.preprocess((val) => {
    if (val === undefined || val === null || val === '') return undefined;
    return val;
  }, z.coerce.number().finite().min(min).max(max).optional());

const optionalPrice = z.preprocess((val) => {
  if (val === undefined || val === null || val === '') return undefined;
  return val;
}, z.coerce.number().finite().min(0).max(10_000_000_000).optional());

const optionalStringFilter = z.preprocess((val) => {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return undefined;
  return trimmed;
}, z.string().max(120).optional());

const optionalOriginNameFilter = z.preprocess((val) => {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return undefined;
  return trimmed;
}, z.string().max(500).optional());

const optionalRadiusKm = z.preprocess((val) => {
  if (val === undefined || val === null || val === '' || val === 'any' || val === 'all') {
    return undefined;
  }
  return Number(val);
}, z.enum(['1', '5', '10', '20', '50']).or(z.literal(1)).or(z.literal(5)).or(z.literal(10)).or(z.literal(20)).or(z.literal(50)).transform((v) => Number(v) as DiscoveryRadiusKm).optional());

export const discoveryProjectsQuerySchema = z.object({
  city_id: optionalPositiveInt,
  q: optionalStringFilter,
  latitude: optionalFiniteNumber(-90, 90),
  longitude: optionalFiniteNumber(-180, 180),
  origin_name: optionalOriginNameFilter,
  place_id: optionalOriginNameFilter,
  radius_km: optionalRadiusKm,
  category: z.preprocess((val) => {
    if (typeof val !== 'string') return undefined;
    const norm = val.trim().toLowerCase();
    if (!norm || norm === 'all') return undefined;
    return norm;
  }, z.string().max(80).optional()),
  sub_category: z.preprocess((val) => {
    if (typeof val !== 'string') return undefined;
    const norm = val.trim().toLowerCase();
    if (!norm || norm === 'all') return undefined;
    return norm;
  }, z.string().max(100).optional()),
  project_type: z.preprocess((val) => {
    if (typeof val !== 'string') return undefined;
    const norm = val.trim().toLowerCase();
    if (!norm || norm === 'all') return undefined;
    return norm;
  }, z.enum(['residential', 'commercial', 'industrial']).optional()),
  property_type: optionalStringFilter,
  bhk: z.preprocess((val) => {
    if (typeof val !== 'string') return undefined;
    const norm = val.trim();
    if (!norm || norm.toLowerCase() === 'all') return undefined;
    return norm;
  }, z.enum(['1', '2', '3', '4+']).optional()),
  min_price: optionalPrice,
  max_price: optionalPrice,
  builder_id: optionalPositiveInt,
  sort_by: z.preprocess((val) => {
    if (typeof val !== 'string' || !val.trim()) return 'relevance';
    return val.trim().toLowerCase();
  }, z.enum(DISCOVERY_SORT_OPTIONS).default('relevance')),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(DISCOVERY_MAX_LIMIT).default(DISCOVERY_DEFAULT_LIMIT),
});

export type DiscoveryProjectsQuery = z.infer<typeof discoveryProjectsQuerySchema>;

export const discoveryProjectIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const discoveryFiltersQuerySchema = z.object({
  city_id: optionalPositiveInt,
});

export const customerMapsAutocompleteQuerySchema = z.object({
  q: z.string().trim().min(2, 'Search query must be at least 2 characters').max(200),
  city_id: optionalPositiveInt,
  lat: optionalFiniteNumber(-90, 90),
  lng: optionalFiniteNumber(-180, 180),
});

export const customerMapsReverseGeocodeQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lng: z.coerce.number().finite().min(-180).max(180),
});
