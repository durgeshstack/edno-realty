import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export type ReviewSourceType = 'booking' | 'site_visit';
export type ReviewerType = 'customer' | 'partner';
export type ReviewStatus = 'published' | 'hidden';

export interface RatingSummary {
  total_reviews: number;
  overall_avg: number;
  project_avg: number;
  amenities_avg: number;
  builder_avg: number;
  service_avg: number;
}

export interface ReviewItem {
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

export interface ReviewsResponse {
  summary: RatingSummary;
  reviews: ReviewItem[];
}

export interface ReviewInviteContext {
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

export interface SubmitReviewPayload {
  project_rating: number;
  amenities_rating: number;
  builder_rating: number;
  service_rating: number;
  comment?: string | null;
}

const EMPTY_SUMMARY: RatingSummary = {
  total_reviews: 0,
  overall_avg: 0,
  project_avg: 0,
  amenities_avg: 0,
  builder_avg: 0,
  service_avg: 0,
};

export async function fetchPublicProjectReviews(projectId: number): Promise<ReviewsResponse> {
  try {
    const res = await apiClient.get<ApiSuccessResponse<ReviewsResponse>>(
      `/public/projects/${projectId}/reviews`,
      { skipAuth: true },
    );
    return res.data ?? { summary: EMPTY_SUMMARY, reviews: [] };
  } catch {
    return { summary: EMPTY_SUMMARY, reviews: [] };
  }
}

export async function fetchPublicBuilderReviews(builderId: number): Promise<ReviewsResponse> {
  try {
    const res = await apiClient.get<ApiSuccessResponse<ReviewsResponse>>(
      `/public/builders/${builderId}/reviews`,
      { skipAuth: true },
    );
    return res.data ?? { summary: EMPTY_SUMMARY, reviews: [] };
  } catch {
    return { summary: EMPTY_SUMMARY, reviews: [] };
  }
}

export async function fetchReviewInvite(token: string): Promise<ReviewInviteContext> {
  const res = await apiClient.get<ApiSuccessResponse<ReviewInviteContext>>(
    `/public/reviews/invite/${encodeURIComponent(token)}`,
    { skipAuth: true },
  );
  return res.data;
}

export async function submitReviewByToken(
  token: string,
  payload: SubmitReviewPayload,
): Promise<ReviewItem> {
  const res = await apiClient.post<ApiSuccessResponse<ReviewItem>>(
    `/public/reviews/invite/${encodeURIComponent(token)}`,
    payload,
    { skipAuth: true },
  );
  return res.data;
}

export async function fetchAdminReviews(params?: {
  status?: string;
  reviewer_type?: string;
}): Promise<ReviewItem[]> {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== 'all') sp.set('status', params.status);
  if (params?.reviewer_type && params.reviewer_type !== 'all') {
    sp.set('reviewer_type', params.reviewer_type);
  }
  const qs = sp.toString();
  const res = await apiClient.get<ApiSuccessResponse<ReviewItem[]>>(
    `/admin/reviews${qs ? `?${qs}` : ''}`,
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function moderateAdminReview(id: number, status: ReviewStatus): Promise<ReviewItem> {
  const res = await apiClient.patch<ApiSuccessResponse<ReviewItem>>(`/admin/reviews/${id}`, {
    status,
  });
  return res.data;
}

export async function deleteAdminReview(id: number): Promise<void> {
  await apiClient.delete(`/admin/reviews/${id}`);
}
