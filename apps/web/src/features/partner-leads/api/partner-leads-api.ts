import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface PartnerLeadListItem {
  id: number;
  lead_code: string;
  customer: { name: string; mobile: string };
  project: { id: number; name: string } | null;
  status: string;
  status_display: string;
  duplicate_status: string;
  submitted_at: string;
  updated_at: string;
}

export interface PartnerLeadListResponse {
  data: PartnerLeadListItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface PartnerLeadStatsResponse {
  partner_id: number;
  total_leads: number;
  approved_leads: number;
  duplicate_pending: number;
  rejected_leads: number;
  bookings_confirmed: number;
  commission_payable: number;
}

export interface PartnerLeadFiltersResponse {
  mapped_cities: Array<{ id: number; name: string; state_code: string }>;
  projects_in_mapped_cities: Array<{ id: number; name: string; city_id: number }>;
  statuses: Array<{ value: string; label: string }>;
}

export interface PartnerLeadDetailResponse {
  id: number;
  lead_code: string;
  status: string;
  status_display: string;
  duplicate_status: string;
  customer: { name: string; mobile: string; email: string | null };
  project: {
    id: number;
    project_code: string;
    name: string;
    builder: { id: number; name: string } | null;
    city: { id: number; name: string; state_code: string };
    location: string | null;
  };
  submission: {
    submitted_at: string;
    updated_at: string;
    source: string;
    source_partner: {
      id: number;
      partner_code: string;
      name: string;
      referral_code: string;
    };
    attribution_type: string;
    attribution_locked_until: string | null;
    notes: string | null;
  };
  booking: {
    id: number;
    booking_code: string;
    booking_date: string;
    status: string;
    status_display: string;
    unit: { unit_number: string; unit_type: string; area_sqft: number };
    agreement_value: number;
  } | null;
  commission: {
    id: number;
    amount: number;
    status: string;
    status_display: string;
    calculated_at: string;
    view_details_link: string;
  } | null;
  timeline_preview: Array<{ date: string; status: string; event: string }>;
  actions_available: {
    can_edit: false;
    can_delete: false;
    can_view_booking: boolean;
    can_view_commission: boolean;
  };
}

export interface SubmitPartnerLeadPayload {
  customer_name: string;
  customer_mobile: string;
  customer_email?: string | null;
  city_id: number;
  project_id: number;
  property_type?: string | null;
  budget_min?: number | null;
  budget_max?: number | null;
  preferred_location?: string | null;
  notes?: string | null;
  consent_given: boolean;
}

export interface PartnerLeadSiteVisitItem {
  id: number;
  site_visit_code: string;
  scheduled_date: string;
  scheduled_time: string | null;
  status: string;
  notes: string | null;
  project_name: string | null;
  sales_executive_name: string | null;
}

export const partnerLeadsApi = {
  list: async (params: {
    search?: string;
    status?: string;
    project_id?: number;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }): Promise<PartnerLeadListResponse> => {
    const sp = new URLSearchParams();
    if (params.search) sp.set('search', params.search);
    if (params.status && params.status !== 'all') sp.set('status', params.status);
    if (params.project_id) sp.set('project_id', String(params.project_id));
    if (params.date_from) sp.set('date_from', params.date_from);
    if (params.date_to) sp.set('date_to', params.date_to);
    sp.set('page', String(params.page ?? 1));
    sp.set('limit', String(params.limit ?? 20));
    const res = await apiClient.get<ApiSuccessResponse<PartnerLeadListResponse>>(
      `/partner/leads?${sp.toString()}`,
    );
    return res.data;
  },
  getStats: async (): Promise<PartnerLeadStatsResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerLeadStatsResponse>>(
      '/partner/leads/stats',
    );
    return res.data;
  },
  getFilters: async (): Promise<PartnerLeadFiltersResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerLeadFiltersResponse>>(
      '/partner/leads/filters',
    );
    return res.data;
  },
  submit: async (payload: SubmitPartnerLeadPayload) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        id: number;
        lead_code: string;
        duplicate_status: string;
        message: string;
      }>
    >('/partner/leads', payload);
    return res.data;
  },
  getDetail: async (id: number): Promise<PartnerLeadDetailResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerLeadDetailResponse>>(
      `/partner/leads/${id}`,
    );
    return res.data;
  },
  listSiteVisits: async (id: number): Promise<PartnerLeadSiteVisitItem[]> => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ lead_id: number; site_visits: PartnerLeadSiteVisitItem[] }>
    >(`/partner/leads/${id}/site-visits`);
    return res.data.site_visits;
  },
  scheduleSiteVisit: async (
    id: number,
    payload: { date: string; time: string; notes?: string },
  ) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        site_visit_id: number;
        site_visit_code: string;
        status: string;
        message: string;
      }>
    >(`/partner/leads/${id}/site-visits`, payload);
    return res.data;
  },
};
