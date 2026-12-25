import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface PartnerBookingListItem {
  id: number;
  booking_code: string;
  customer: { name: string; mobile: string };
  project: { id: number; name: string };
  unit: { unit_number: string; unit_type: string };
  booking_date: string;
  total_value: number;
  agreement_value: number;
  status: string;
  status_display: string;
  commission: {
    id: number;
    amount: number;
    status: string;
    status_display: string;
  } | null;
}

export interface PartnerBookingListResponse {
  data: PartnerBookingListItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface PartnerBookingStatsResponse {
  partner_id: number;
  total_bookings: number;
  confirmed: number;
  under_verification: number;
  cancelled: number;
  total_business_value: number;
  total_commission_earned: number;
  commission_payable: number;
  commission_paid: number;
}

export interface PartnerBookingFiltersResponse {
  projects: Array<{ id: number; name: string; city_id: number }>;
  statuses: Array<{ value: string; label: string }>;
  commission_statuses: Array<{ value: string; label: string }>;
}

export interface PartnerBookingDetailResponse {
  id: number;
  booking_code: string;
  status: string;
  status_display: string;
  customer: { name: string; mobile: string; email: string | null };
  project: {
    id: number;
    project_code: string;
    name: string;
    builder: { id: number; name: string };
    city: { id: number; name: string; state_code: string };
    location: string | null;
  };
  unit: {
    unit_number: string;
    floor: string | null;
    unit_type: string | null;
    area_sqft: number;
    price: number;
  };
  booking_details: {
    booking_date: string;
    booking_amount: number;
    total_value: number;
    agreement_value: number;
    booking_created_at: string;
    builder_confirmed_at: string | null;
    crm_verified_at: string | null;
    confirmed_at: string | null;
  };
  attribution: {
    attributed_to_partner: {
      id: number;
      partner_code: string;
      name: string;
      referral_code: string;
    };
    attribution_locked_until: string | null;
  };
  commission: {
    id: number;
    amount: number;
    status: string;
    status_display: string;
    calculated_at: string;
    paid_at?: string | null;
    view_details_link: string;
  } | null;
  cancellation: {
    cancelled_at: string;
    reason: string;
    category?: string | null;
    category_display?: string | null;
  } | null;
  clawback: {
    id: number;
    amount: number;
    status: string;
    reason: string;
    created_at: string;
  } | null;
  timeline_preview: Array<{ date: string; status: string; display: string }>;
}

export const partnerBookingsApi = {
  list: async (params: {
    search?: string;
    status?: string;
    project_id?: number;
    commission_status?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }): Promise<PartnerBookingListResponse> => {
    const sp = new URLSearchParams();
    if (params.search) sp.set('search', params.search);
    if (params.status && params.status !== 'all') sp.set('status', params.status);
    if (params.project_id) sp.set('project_id', String(params.project_id));
    if (params.commission_status && params.commission_status !== 'all') {
      sp.set('commission_status', params.commission_status);
    }
    if (params.date_from) sp.set('date_from', params.date_from);
    if (params.date_to) sp.set('date_to', params.date_to);
    sp.set('page', String(params.page ?? 1));
    sp.set('limit', String(params.limit ?? 20));
    const res = await apiClient.get<ApiSuccessResponse<PartnerBookingListResponse>>(
      `/partner/bookings?${sp.toString()}`,
    );
    return res.data;
  },
  getStats: async (): Promise<PartnerBookingStatsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerBookingStatsResponse>>(
      '/partner/bookings/stats',
    );
    return res.data;
  },
  getFilters: async (): Promise<PartnerBookingFiltersResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerBookingFiltersResponse>>(
      '/partner/bookings/filters',
    );
    return res.data;
  },
  getDetail: async (id: number): Promise<PartnerBookingDetailResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerBookingDetailResponse>>(
      `/partner/bookings/${id}`,
    );
    return res.data;
  },
};
