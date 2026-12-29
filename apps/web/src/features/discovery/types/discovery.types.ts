export type DiscoveryRadiusKm = 1 | 5 | 10 | 20 | 50;

export type DiscoverySortBy = 'relevance' | 'price_low' | 'price_high' | 'newest' | 'name';

export interface DiscoveryCity {
  id: number;
  name: string;
  state_code: string;
  state_name: string;
  projects_count: number;
}

export interface DiscoveryOption {
  value: string;
  label: string;
}

export interface DiscoveryBuilderOption {
  id: number;
  name: string;
}

export interface DiscoverySubCategoryOption {
  name: string;
  slug: string;
}

export interface DiscoveryCategoryOption {
  name: string;
  slug: string;
  subCategories: DiscoverySubCategoryOption[];
}

export interface DiscoveryFiltersData {
  categories?: DiscoveryCategoryOption[];
  project_types: DiscoveryOption[];
  property_types: DiscoveryOption[];
  bhk_options: DiscoveryOption[];
  budget_range: {
    min: number;
    max: number;
  };
  builders: DiscoveryBuilderOption[];
}

export interface DiscoveryStatsData {
  total_published_projects: number;
  total_cities: number;
  total_builders: number;
  total_available_units: number;
}

export interface DiscoverySearchOrigin {
  display_name: string | null;
  latitude: number;
  longitude: number;
  place_id: string | null;
}

export interface DiscoveryProjectCardItem {
  id: number;
  project_code: string;
  name: string;
  project_type: string;
  location: string | null;
  city: {
    id: number;
    name: string;
    state_code: string;
  };
  latitude: number | null;
  longitude: number | null;
  builder: {
    id: number;
    name: string;
  };
  price_range: {
    min: number | null;
    max: number | null;
  };
  available_units: number;
  unit_types: string[];
  cover_image_url: string | null;
  distance_km: number | null;
  rera_number: string | null;
  possession_date?: string | null;
  approved_at: string | null;
  updated_at: string;
}

export interface DiscoveryProjectsResponseData {
  city: {
    id: number;
    name: string;
    state_code: string;
  } | null;
  search_origin: DiscoverySearchOrigin | null;
  filters: {
    q: string | null;
    radius_km: DiscoveryRadiusKm | null;
    category: string | null;
    sub_category: string | null;
    project_type: string | null;
    property_type: string | null;
    bhk: string | null;
    min_price: number | null;
    max_price: number | null;
    builder_id: number | null;
    sort_by: DiscoverySortBy;
  };
  results: DiscoveryProjectCardItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  cache: {
    source: 'cache' | 'database';
    ttl_seconds: number;
  };
  warnings: string[];
}

export interface DiscoveryProjectMediaItem {
  id: number;
  media_type: string;
  url: string;
  is_primary: boolean;
  sort_order: number;
  label: string | null;
  file_name: string | null;
}

export interface DiscoveryUnitConfigSummary {
  unit_type: string;
  available_count: number;
  min_price: number | null;
  max_price: number | null;
  min_area_sqft: number | null;
  max_area_sqft: number | null;
}

export interface DiscoveryProjectDetailData {
  id: number;
  project_code: string;
  name: string;
  description: string | null;
  project_type: string;
  location: string | null;
  city: {
    id: number;
    name: string;
    state_code: string;
  };
  latitude: number | null;
  longitude: number | null;
  rera_number: string | null;
  possession_date?: string | null;
  launch_date?: string | null;
  total_towers?: number | null;
  total_floors: number | null;
  key_highlights?: string[];
  amenities: string[];
  parking: string | null;
  approved_at: string | null;
  updated_at: string;
  builder: {
    id: number;
    name: string;
  };
  price_range: {
    min: number | null;
    max: number | null;
  };
  available_units: number;
  cover_image_url: string | null;
  media: DiscoveryProjectMediaItem[];
  unit_configurations: DiscoveryUnitConfigSummary[];
}

export interface CustomerMapSuggestion {
  place_id: string;
  display_name: string;
  main_text: string;
  secondary_text: string;
  latitude: number | null;
  longitude: number | null;
}

export interface CustomerReverseGeocodeData {
  display_name: string;
  latitude: number;
  longitude: number;
  place_id: string | null;
}

export interface DiscoveryQueryParams {
  city_id?: number;
  q?: string;
  latitude?: number;
  longitude?: number;
  origin_name?: string;
  place_id?: string;
  radius_km?: DiscoveryRadiusKm;
  category?: string;
  sub_category?: string;
  project_type?: string;
  property_type?: string;
  bhk?: string;
  min_price?: number;
  max_price?: number;
  builder_id?: number;
  sort_by?: DiscoverySortBy;
  page?: number;
  limit?: number;
}
