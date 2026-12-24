import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface PartnerKpiMetric {
  total: number;
  previous_total: number;
  delta_percent: number | null;
}

export interface PartnerSummaryResponse {
  partner: {
    id: number;
    partner_code: string;
    name: string;
    category: string;
    referral_code: string;
  };
  filters: {
    from: string;
    to: string;
    previous_period: { from: string; to: string };
  };
  kpi: {
    total_leads: PartnerKpiMetric;
    approved_leads: PartnerKpiMetric;
    total_bookings: PartnerKpiMetric;
    commission_earned: PartnerKpiMetric;
    commission_paid: PartnerKpiMetric;
  };
  commission_summary: {
    earned_all_time: number;
    paid_all_time: number;
    payable: number;
    clawback_pending: number;
    available_for_payout: number;
    min_payout_amount: number;
    can_request_payout: boolean;
  };
  generated_at: string;
  cache_ttl_seconds: number;
  refreshed_manually: boolean;
}

export interface PartnerLeadFunnelResponse {
  stages: {
    submitted: number;
    approved: number;
    booking: number;
    verified: number;
  };
  previous_period: {
    submitted: number;
    approved: number;
    booking: number;
    verified: number;
  };
  delta_percent: {
    submitted: number | null;
    approved: number | null;
    booking: number | null;
    verified: number | null;
  };
  conversion: {
    submitted_to_booking_percent: number;
    booking_to_verified_percent: number;
  };
}

export interface PartnerTopProjectsResponse {
  projects: Array<{
    id: number;
    project_name: string;
    city: { id: number; name: string };
    leads: number;
    bookings: number;
  }>;
}

export interface PartnerMappedCitiesResponse {
  cities: Array<{
    id: number;
    name: string;
    state_code: string;
    state_name: string;
  }>;
}

export interface PartnerReferralCodeResponse {
  referral_code: string;
  share_link: string;
  customize_link: string;
}

export interface PartnerActivityFeedResponse {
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

function buildParams(from: string, to: string, bypassCache?: boolean): string {
  const sp = new URLSearchParams({ from, to });
  if (bypassCache) sp.set('bypass_cache', 'true');
  return sp.toString();
}

export const partnerDashboardApi = {
  getSummary: async (from: string, to: string, bypassCache = false) => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerSummaryResponse>>(
      `/partner/dashboard/summary?${buildParams(from, to, bypassCache)}`,
    );
    return res.data;
  },
  getLeadFunnel: async (from: string, to: string, bypassCache = false) => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerLeadFunnelResponse>>(
      `/partner/dashboard/lead-funnel?${buildParams(from, to, bypassCache)}`,
    );
    return res.data;
  },
  getTopProjects: async (from: string, to: string, bypassCache = false) => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerTopProjectsResponse>>(
      `/partner/dashboard/top-projects?${buildParams(from, to, bypassCache)}`,
    );
    return res.data;
  },
  getMappedCities: async (bypassCache = false) => {
    const q = bypassCache ? '?bypass_cache=true' : '';
    const res = await apiClient.get<ApiSuccessResponse<PartnerMappedCitiesResponse>>(
      `/partner/dashboard/mapped-cities${q}`,
    );
    return res.data;
  },
  getReferralCode: async (bypassCache = false) => {
    const q = bypassCache ? '?bypass_cache=true' : '';
    const res = await apiClient.get<ApiSuccessResponse<PartnerReferralCodeResponse>>(
      `/partner/dashboard/referral-code${q}`,
    );
    return res.data;
  },
  getActivityFeed: async (bypassCache = false) => {
    const q = bypassCache ? '?bypass_cache=true' : '';
    const res = await apiClient.get<ApiSuccessResponse<PartnerActivityFeedResponse>>(
      `/partner/dashboard/activity-feed${q}`,
    );
    return res.data;
  },
};
