export const PROJECT_DETAIL_CACHE_TTL_SECONDS = 300; // 5 minutes
export const SIGNED_MEDIA_TTL_SECONDS = 300; // 5 minutes per CP-02 BR-7

export const CUSTOMER_PROJECTS_RATE_LIMIT = {
  max: 120,
  timeWindow: '1 minute',
} as const;

export const DEFAULT_UNITS_LIMIT = 20;
export const MAX_UNITS_LIMIT = 100;

export const DEFAULT_SIMILAR_LIMIT = 4;
export const MAX_SIMILAR_LIMIT = 6;

export const SIMILAR_NEARBY_RADIUS_KM = 10;

export const UNIT_SORT_FIELDS = ['unit_number', 'area_sqft', 'price'] as const;
export type UnitSortField = (typeof UNIT_SORT_FIELDS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];
