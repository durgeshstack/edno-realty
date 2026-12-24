import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface BuilderKpiMetric {
  total: number;
  previous_total: number;
  delta_percent: number | null;
}

export interface BuilderDashboardSummaryResponse {
  builder: {
    id: number;
    builder_code: string;
    name: string;
    type: string;
  };
  filters: {
    from: string;
    to: string;
    previous_period: { from: string; to: string };
  };
  kpi: {
    total_projects: BuilderKpiMetric;
    total_units: BuilderKpiMetric;
    total_bookings: BuilderKpiMetric;
    pending_confirmation: BuilderKpiMetric;
    commission_received: BuilderKpiMetric;
    commission_pending: BuilderKpiMetric;
  };
  pending_actions: {
    projects_pending_approval: number;
    bookings_pending_confirmation: number;
    inventory_pending_verification: number;
  };
  commission_summary: {
    expected_all_time: number;
    received_all_time: number;
    pending: number;
    reversed: number;
  };
  generated_at: string;
  cache_ttl_seconds: number;
  refreshed_manually: boolean;
}

export interface BuilderPendingBookingItem {
  id: number;
  booking_code: string;
  customer: { name: string };
  project: { id: number; name: string };
  unit: { unit_number: string; unit_type: string };
  booking_date: string;
  total_value: number;
  agreement_value: number;
  builder_action_deadline: string | null;
  days_until_auto_cancel: number | null;
}

export interface BuilderPendingBookingsResponse {
  bookings: BuilderPendingBookingItem[];
  total: number;
}

export interface BuilderProjectStatusResponse {
  counts: {
    published: number;
    pending_approval: number;
    draft: number;
    rejected: number;
    archived: number;
  };
  total: number;
}

export interface BuilderInventoryStatusResponse {
  counts: {
    available: number;
    booked: number;
    sold: number;
    blocked: number;
    on_hold: number;
  };
  total: number;
}

export interface BuilderMappedCitiesResponse {
  cities: Array<{ id: number; name: string; state_code: string }>;
}

export interface BuilderActivityFeedResponse {
  events: Array<{
    type: string;
    title: string;
    description: string;
    timestamp: string;
    link: string;
    icon: string;
  }>;
  total: number;
}

function qs(from: string, to: string, bypassCache: boolean): string {
  const sp = new URLSearchParams({ from, to });
  if (bypassCache) sp.set('bypass_cache', 'true');
  return sp.toString();
}

export const builderDashboardApi = {
  getSummary: async (from: string, to: string, bypassCache = false) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderDashboardSummaryResponse>>(
      `/builder/dashboard/summary?${qs(from, to, bypassCache)}`,
    );
    return res.data;
  },

  getPendingBookings: async (bypassCache = false) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderPendingBookingsResponse>>(
      `/builder/dashboard/pending-bookings${bypassCache ? '?bypass_cache=true' : ''}`,
    );
    return res.data;
  },

  getProjectStatus: async (bypassCache = false) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderProjectStatusResponse>>(
      `/builder/dashboard/project-status${bypassCache ? '?bypass_cache=true' : ''}`,
    );
    return res.data;
  },

  getInventoryStatus: async (bypassCache = false) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderInventoryStatusResponse>>(
      `/builder/dashboard/inventory-status${bypassCache ? '?bypass_cache=true' : ''}`,
    );
    return res.data;
  },

  getMappedCities: async (bypassCache = false) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderMappedCitiesResponse>>(
      `/builder/dashboard/mapped-cities${bypassCache ? '?bypass_cache=true' : ''}`,
    );
    return res.data;
  },

  getActivityFeed: async (bypassCache = false) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderActivityFeedResponse>>(
      `/builder/dashboard/activity-feed${bypassCache ? '?bypass_cache=true' : ''}`,
    );
    return res.data;
  },

  confirmBooking: async (bookingId: number) => {
    const res = await apiClient.post<ApiSuccessResponse<unknown>>(
      `/builder/bookings/${bookingId}/confirm`,
      {},
    );
    return res.data;
  },

  rejectBooking: async (bookingId: number, reason: string) => {
    const res = await apiClient.post<ApiSuccessResponse<unknown>>(
      `/builder/bookings/${bookingId}/reject`,
      { reason },
    );
    return res.data;
  },
};
