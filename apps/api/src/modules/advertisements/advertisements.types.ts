export type AdvertisementType = 'carousel' | 'video';
export type AdvertisementStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected';

export interface AdvertisementSlideRow {
  id: string | number;
  advertisement_id: string | number;
  image_url: string;
  caption: string | null;
  cta_label: string | null;
  cta_url: string | null;
  sort_order: number;
  created_at: string | Date;
}

export interface AdvertisementRow {
  id: string | number;
  title: string;
  subtitle: string | null;
  ad_type: AdvertisementType;
  builder_id: string | number | null;
  builder_name?: string | null;
  project_id: string | number | null;
  project_name?: string | null;
  city_id: string | number | null;
  city_name?: string | null;
  cta_label: string | null;
  cta_url: string | null;
  video_url: string | null;
  video_poster_url: string | null;
  status: AdvertisementStatus;
  rejection_reason: string | null;
  is_active: boolean;
  priority: number;
  starts_at: string | Date | null;
  ends_at: string | Date | null;
  created_by: string | number | null;
  approved_by: string | number | null;
  approved_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface AdvertisementSlideDto {
  id: number;
  image_url: string;
  caption: string | null;
  cta_label: string | null;
  cta_url: string | null;
  sort_order: number;
}

export interface AdvertisementDto {
  id: number;
  title: string;
  subtitle: string | null;
  ad_type: AdvertisementType;
  builder_id: number | null;
  builder_name: string | null;
  project_id: number | null;
  project_name: string | null;
  city_id: number | null;
  city_name: string | null;
  cta_label: string | null;
  cta_url: string | null;
  video_url: string | null;
  video_poster_url: string | null;
  status: AdvertisementStatus;
  rejection_reason: string | null;
  is_active: boolean;
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
  is_live_now: boolean;
  slides: AdvertisementSlideDto[];
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}
