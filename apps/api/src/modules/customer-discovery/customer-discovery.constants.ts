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

export const PROJECT_CATEGORIES_CATALOG = [
  {
    name: 'Residential',
    slug: 'residential',
    subCategories: [
      { name: 'Apartment', slug: 'apartment' },
      { name: 'Villa & Independent House', slug: 'villa-and-independent-house' },
      { name: 'Plot', slug: 'plot' },
      { name: 'Penthouse', slug: 'penthouse' },
    ],
  },
  {
    name: 'Commercial',
    slug: 'commercial',
    subCategories: [
      { name: 'Office', slug: 'office' },
      { name: 'Shop', slug: 'shop' },
      { name: 'Showroom', slug: 'showroom' },
      { name: 'Mall', slug: 'mall' },
      { name: 'Warehouse', slug: 'warehouse' },
      { name: 'Hospitality', slug: 'hospitality' },
      { name: 'Institutional', slug: 'institutional' },
      { name: 'Commercial Plot', slug: 'commercial-plot' },
    ],
  },
  {
    name: 'Industrial',
    slug: 'industrial',
    subCategories: [
      { name: 'Factory', slug: 'factory' },
      { name: 'Industrial Shed', slug: 'industrial-shed' },
      { name: 'Industrial Plot', slug: 'industrial-plot' },
      { name: 'Logistics Park', slug: 'logistics-park' },
    ],
  },
] as const;

export const CATEGORY_SLUG_TO_CODE: Record<string, string> = {
  residential: 'RESIDENTIAL',
  commercial: 'COMMERCIAL',
  industrial: 'INDUSTRIAL',
};

export const SUB_CATEGORY_SLUG_TO_CODE: Record<string, string> = {
  apartment: 'APARTMENT',
  'villa-and-independent-house': 'VILLA_INDEPENDENT_HOUSE',
  plot: 'PLOT',
  penthouse: 'PENTHOUSE',
  office: 'OFFICE',
  shop: 'SHOP',
  showroom: 'SHOWROOM',
  mall: 'MALL',
  warehouse: 'WAREHOUSE',
  hospitality: 'HOSPITALITY',
  institutional: 'INSTITUTIONAL',
  'commercial-plot': 'COMMERCIAL_PLOT',
  factory: 'FACTORY',
  'industrial-shed': 'INDUSTRIAL_SHED',
  'industrial-plot': 'INDUSTRIAL_PLOT',
  'logistics-park': 'LOGISTICS_PARK',
};

export const PROJECT_TYPE_OPTIONS = [
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'industrial', label: 'Industrial' },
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
