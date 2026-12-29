export interface ProjectBreadcrumbItem {
  label: string;
  url: string | null;
}

export interface PropertyDetailData {
  id: number;
  project_code: string;
  slug: string;
  name: string;
  description: string | null;
  project_type: string;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  place_id: string | null;
  rera_number: string | null;
  total_floors: number | null;
  total_towers?: number | null;
  possession_date?: string | null;
  launch_date?: string | null;
  amenities: string[];
  parking: string | null;
  key_highlights?: string[];
  status: string;
  approved_at: string | null;
  city: {
    id: number;
    name: string;
    state_code: string;
    state_name: string;
  };
  builder: {
    id: number;
    name: string;
    type: string | null;
  };
  price_range: {
    min: number | null;
    max: number | null;
  };
  area_range?: {
    min: number | null;
    max: number | null;
  };
  available_units_count: number;
  unit_types_available: string[];
  last_verified_at: string | null;
  media_summary: {
    total_images: number;
    total_videos: number;
    total_floor_plans: number;
    total_brochures: number;
    total_price_lists: number;
    primary_image_url: string | null;
  };
  distance_km: number | null;
  share_url: string;
  breadcrumb: ProjectBreadcrumbItem[];
  actions_available: {
    can_enquire: boolean;
    can_request_site_visit: boolean;
    can_share: boolean;
  };
}

export interface AvailableUnitRow {
  id: number;
  unit_number: string;
  floor: string | null;
  unit_type: string | null;
  area_sqft: number | null;
  price: number | null;
  last_verified_at: string | null;
}

export interface ProjectUnitsResponseData {
  data: AvailableUnitRow[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  filters: {
    unit_type: string;
    bhk: string;
    sort_by: string;
    sort_order: string;
  };
  summary: {
    min_price: number | null;
    max_price: number | null;
    available_count: number;
  };
}

export interface ProjectMediaItem {
  id: number;
  media_type: string;
  url: string;
  signed_url: string;
  label: string | null;
  file_name: string | null;
  is_primary: boolean;
  sort_order: number;
}

export interface ProjectMediaResponseData {
  project_id: number;
  media: ProjectMediaItem[];
  total: number;
  expires_in_seconds: number;
}

export interface SimilarProjectCard {
  id: number;
  project_code: string;
  slug: string;
  name: string;
  location: string | null;
  city_name: string;
  project_type: string;
  builder_name: string;
  price_range: {
    min: number | null;
    max: number | null;
  };
  available_units: number;
  cover_image_url: string | null;
  distance_km: number | null;
}

export interface SimilarProjectsResponseData {
  projects: SimilarProjectCard[];
  total: number;
}

export interface ProjectMapData {
  embed_url: string | null;
  static_map_url: string | null;
  latitude: number | null;
  longitude: number | null;
  open_in_maps_url: string | null;
  zoom: number;
  location: string | null;
}
