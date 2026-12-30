export type ReviewSourceType = 'booking' | 'site_visit';
export type ReviewerType = 'customer' | 'partner';
export type ReviewStatus = 'published' | 'hidden';

export interface ReviewInvitationRow {
  id: string | number;
  token: string;
  source_type: ReviewSourceType;
  source_id: string | number;
  project_id: string | number;
  project_name?: string | null;
  builder_id: string | number;
  builder_name?: string | null;
  city_id: string | number;
  city_name?: string | null;
  reviewer_type: ReviewerType;
  reviewer_id: string | number | null;
  reviewer_name: string;
  reviewer_email: string | null;
  reviewer_mobile: string | null;
  email_sent_at: string | Date | null;
  whatsapp_sent_at: string | Date | null;
  used_at: string | Date | null;
  expires_at: string | Date;
  created_at: string | Date;
}

export interface ReviewRow {
  id: string | number;
  invitation_id: string | number;
  project_id: string | number;
  project_name?: string | null;
  builder_id: string | number;
  builder_name?: string | null;
  city_id: string | number;
  city_name?: string | null;
  reviewer_type: ReviewerType;
  reviewer_id: string | number | null;
  reviewer_name: string;
  source_type: ReviewSourceType;
  project_rating: number;
  amenities_rating: number;
  builder_rating: number;
  service_rating: number;
  comment: string | null;
  is_verified_visit: boolean;
  status: ReviewStatus;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface RatingSummaryDto {
  total_reviews: number;
  overall_avg: number;
  project_avg: number;
  amenities_avg: number;
  builder_avg: number;
  service_avg: number;
}

export interface ReviewDto {
  id: number;
  project_id: number;
  project_name: string;
  builder_id: number;
  builder_name: string;
  city_id: number;
  city_name: string;
  reviewer_type: ReviewerType;
  reviewer_name: string;
  source_type: ReviewSourceType;
  project_rating: number;
  amenities_rating: number;
  builder_rating: number;
  service_rating: number;
  overall_rating: number;
  comment: string | null;
  is_verified_visit: boolean;
  status: ReviewStatus;
  created_at: string;
}

export interface ReviewInviteContextDto {
  token: string;
  already_submitted: boolean;
  expired: boolean;
  source_type: ReviewSourceType;
  reviewer_type: ReviewerType;
  reviewer_name: string;
  project_id: number;
  project_name: string;
  builder_name: string;
  city_name: string;
}
