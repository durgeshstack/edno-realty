import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export type BuilderBookingStatus =
  | 'pending'
  | 'builder_confirmed'
  | 'crm_verified'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'auto_cancelled';

export interface BookingDeadlineCountdown {
  deadline: string | null;
  days_remaining: number | null;
  hours_remaining: number | null;
  is_urgent: boolean;
  is_expired: boolean;
}

export interface BuilderBookingListItem {
  id: number;
  booking_code: string;
  booking_date: string;
  booking_amount: number;
  total_value: number;
  agreement_value: number;
  status: BuilderBookingStatus;
  status_display: string;
  customer: { name: string; mobile_masked: string };
  project: { id: number; name: string };
  unit: { unit_number: string; unit_type: string };
  deadline: BookingDeadlineCountdown | null;
  created_at: string;
}

export interface BuilderBookingTimelineEvent {
  date: string;
  status: string;
  display: string;
  actor_type: 'builder' | 'company';
  actor_name: string;
  notes: string | null;
}

export interface BuilderBookingDetailResponse {
  id: number;
  booking_code: string;
  booking_date: string;
  booking_amount: number;
  total_value: number;
  agreement_value: number;
  status: BuilderBookingStatus;
  status_display: string;
  customer: { name: string; mobile: string; email: string };
  project: { id: number; name: string; project_code: string };
  unit: {
    id: number;
    unit_number: string;
    unit_type: string;
    floor: string | null;
    area_sqft: number;
    listed_price: number;
  };
  deadline: BookingDeadlineCountdown | null;
  builder_confirmed_at: string | null;
  builder_notes: string | null;
  crm_verified_at: string | null;
  crm_verification_status: 'pending' | 'verified' | null;
  rejection_info: {
    rejected_by: 'builder' | 'crm';
    reason: string | null;
    rejected_at: string | null;
  } | null;
  cancellation_info: {
    cancelled_at: string | null;
    category: string | null;
    reason: string | null;
  } | null;
  commission: {
    commission_percent: number;
    base_amount: number;
    expected_amount: number;
    paid_amount: number;
    status: string;
    paid_date: string | null;
  } | null;
  timeline: BuilderBookingTimelineEvent[];
  created_at: string;
}

export interface BuilderBookingsFiltersResponse {
  projects: Array<{ id: number; name: string }>;
  statuses: Array<{ value: string; label: string }>;
}

export interface BuilderBookingsStatsResponse {
  builder_id: number;
  total_bookings: number;
  by_status: Record<BuilderBookingStatus, number>;
  pending_confirmations: number;
  urgent_pending: number;
  total_confirmed_value: number;
}

function buildListQs(params: {
  status?: string;
  project_id?: string;
  pending_only?: boolean;
  search?: string;
  from?: string;
  to?: string;
  sort?: string;
  page?: number;
  limit?: number;
}): string {
  const sp = new URLSearchParams();
  if (params.status && params.status !== 'all') sp.set('status', params.status);
  if (params.project_id && params.project_id !== 'all') sp.set('project_id', params.project_id);
  if (params.pending_only) sp.set('pending_only', 'true');
  if (params.search) sp.set('search', params.search);
  if (params.from) sp.set('from', params.from);
  if (params.to) sp.set('to', params.to);
  if (params.sort) sp.set('sort', params.sort);
  sp.set('page', String(params.page ?? 1));
  sp.set('limit', String(params.limit ?? 20));
  return sp.toString();
}

export const builderBookingsApi = {
  list: async (params: Parameters<typeof buildListQs>[0]) => {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        bookings: BuilderBookingListItem[];
        pagination: { page: number; limit: number; total: number; total_pages: number };
      }>
    >(`/builder/bookings?${buildListQs(params)}`);
    return res.data;
  },

  getFilters: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderBookingsFiltersResponse>>(
      '/builder/bookings/filters',
    );
    return res.data;
  },

  getStats: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderBookingsStatsResponse>>(
      '/builder/bookings/stats',
    );
    return res.data;
  },

  getDetail: async (id: number) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderBookingDetailResponse>>(
      `/builder/bookings/${id}`,
    );
    return res.data;
  },

  confirm: async (id: number, notes?: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ id: number; status: string; message: string }>
    >(`/builder/bookings/${id}/confirm`, { notes });
    return res.data;
  },

  reject: async (id: number, reason?: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ id: number; status: string; message: string }>
    >(`/builder/bookings/${id}/reject`, { reason });
    return res.data;
  },

  exportExcel: async (params: Parameters<typeof buildListQs>[0]) => {
    const token = useAuthStore.getState().accessToken;
    const res = await fetch(`${getApiBaseUrl()}/builder/bookings/export?${buildListQs(params)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Failed to export bookings.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Bookings_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
