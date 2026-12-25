export const DISCOVERY_RADIUS_OPTIONS = [1, 5, 10, 20, 50] as const;

export type DiscoveryRadiusKm = (typeof DISCOVERY_RADIUS_OPTIONS)[number];

export const DISCOVERY_DEFAULT_RADIUS_KM: DiscoveryRadiusKm = 5;

export const DISCOVERY_SORT_OPTIONS = [
  'relevance',
  'price_low',
  'price_high',
  'newest',
  'name',
] as const;

export type DiscoverySortBy = (typeof DISCOVERY_SORT_OPTIONS)[number];

export const DISCOVERY_CACHE_TTL_SECONDS = 300;

export const DISCOVERY_DEFAULT_LIMIT = 20;
export const DISCOVERY_MAX_LIMIT = 100;

export const DISCOVERY_RATE_LIMIT = {
  max: 120,
  timeWindow: '1 minute',
} as const;

export const CUSTOMER_MAPS_RATE_LIMIT = {
  max: 60,
  timeWindow: '1 minute',
} as const;

export const PROJECT_TYPE_OPTIONS = [
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
] as const;

export const PROPERTY_TYPE_OPTIONS = [
  { value: '2 BHK', label: '2 BHK' },
  { value: '3 BHK', label: '3 BHK' },
  { value: 'Villa', label: 'Villa' },
  { value: 'Plot', label: 'Plot' },
  { value: 'Commercial', label: 'Commercial' },
] as const;

export const BHK_OPTIONS = [
  { value: '1', label: '1 BHK' },
  { value: '2', label: '2 BHK' },
  { value: '3', label: '3 BHK' },
  { value: '4+', label: '4+ BHK' },
] as const;

export const DEFAULT_BUDGET_RANGE = {
  min: 0,
  max: 50000000, // ₹5 Cr
} as const;

export const EARTH_RADIUS_KM = 6371;
