export type ProjectType = 'residential' | 'commercial';

export type ProjectStatus =
  | 'draft'
  | 'pending_approval'
  | 'published'
  | 'rejected'
  | 'archived';

export type ProjectMediaType = 'image' | 'video' | 'floor_plan' | 'brochure' | 'price_list';

export type ProjectUnitStatus = 'available' | 'on_hold' | 'blocked';

export type ProjectReviewAction =
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'unpublished'
  | 'archived'
  | 'resubmitted'
  | 'auto_unpublished'
  | 'internal_notes_update';

export type ProjectActorType = 'builder' | 'city_admin' | 'super_admin' | 'system';

export interface ProjectBuilderRef {
  id: number;
  builder_code: string;
  name: string;
  type: 'international' | 'national' | 'regional' | 'local';
  contact_email: string;
  contact_mobile: string;
}

export interface ProjectCityRef {
  id: number;
  name: string;
  state_code: string;
  has_city_admin: boolean;
}

export interface ProjectMediaItem {
  id: number;
  type: ProjectMediaType;
  label: string;
  file_name: string;
  url: string;
  sort_order: number;
}

export interface ProjectUnitSample {
  id: number;
  unit_number: string;
  floor: string;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: ProjectUnitStatus;
}

export interface ProjectUnitsSummary {
  total: number;
  by_status: {
    available: number;
    on_hold: number;
    blocked: number;
  };
  sample: ProjectUnitSample[];
}

export interface ProjectReviewHistoryEntry {
  id: string;
  project_id: number;
  from_status: ProjectStatus;
  to_status: ProjectStatus;
  action: ProjectReviewAction;
  actor_type: ProjectActorType;
  actor_name: string;
  reason: string | null;
  internal_notes: string | null;
  created_at: string;
}

export interface ProjectRecord {
  id: number;
  project_code: string;
  name: string;
  description: string;
  project_type: ProjectType;
  location: string;
  rera_number: string;
  status: ProjectStatus;
  billing_model?: 'commission' | 'lead_sale';
  lead_price?: number | null;
  builder_commission_percent?: number | null;
  builder: ProjectBuilderRef;
  city: ProjectCityRef;
  media: ProjectMediaItem[];
  units: ProjectUnitsSummary;
  active_bookings_count: number;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_at: string | null;
  rejection_reason: string | null;
  unpublished_by: string | null;
  unpublished_at: string | null;
  unpublished_reason: string | null;
  archived_by: string | null;
  archived_at: string | null;
  archived_reason: string | null;
  internal_notes: string;
  created_at: string;
  updated_at: string;
}

export interface ArchiveBlockedDetails {
  active_bookings_count: number;
}
