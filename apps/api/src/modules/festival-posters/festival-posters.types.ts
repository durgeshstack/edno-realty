export type FestivalDisplayType = 'modal' | 'banner' | 'both';

export type FestivalPosterStatus = 'active' | 'scheduled' | 'expired' | 'inactive';

export interface FestivalPosterRow {
  id: string | number;
  title: string;
  subtitle: string | null;
  image_file_id: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_url: string | null;
  display_type: FestivalDisplayType;
  is_active: boolean;
  starts_at: string | Date | null;
  ends_at: string | Date | null;
  created_by: string | number | null;
  updated_by: string | number | null;
  created_at: string | Date;
  updated_at: string | Date;
  deleted_at: string | Date | null;
}

export interface FestivalPosterDto {
  id: number;
  title: string;
  subtitle: string | null;
  image_file_id: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_url: string | null;
  display_type: FestivalDisplayType;
  is_active: boolean;
  computed_status: FestivalPosterStatus;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
}
