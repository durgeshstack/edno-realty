import { apiClient } from '@/lib/api-client';

export interface PartnerCommissionSummaryResponse {
  partner_id: number;
  total_earned: number;
  payable: number;
  paid: number;
  clawback_pending: number;
  available_for_payout: number;
  commission_count: {
    total: number;
    payable: number;
    paid: number;
    reversed: number;
    clawback: number;
  };
  generated_at: string;
}

export interface PartnerCommissionByBookingItem {
  id: number;
  booking: { id: number; booking_code: string };
  project: { id: number; name: string };
  agreement_value: number;
  applicable_rate: number;
  base_commission_amount: number;
  flat_bonus_amount: number;
  extra_rate_bonus_amount: number;
  campaign_bonus_amount: number;
  total_amount: number;
  status: string;
  status_display: string;
  calculated_at: string;
  paid_at: string | null;
}

export interface PartnerCommissionListResponse {
  data: PartnerCommissionByBookingItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface PartnerCommissionDetailResponse {
  id: number;
  booking: {
    id: number;
    booking_code: string;
    booking_date: string;
    agreement_value: number;
  };
  project: {
    id: number;
    name: string;
    builder: { id: number; name: string };
  };
  breakdown: {
    base_commission_amount: number;
    flat_bonus_amount: number;
    extra_rate_bonus_amount: number;
    campaign_bonus_amount: number;
    total_amount: number;
  };
  rule_snapshot: {
    commission_rule_code: string;
    rule_name: string;
    commission_base_type: string;
    commission_base_amount: number;
    rate_percent: number;
    flat_bonus_amount: number;
    extra_rate_bonus: number;
    evaluation_period: string;
    slab_calculation_type: string;
    slab_unlocked: {
      min_units?: number;
      max_units?: number | null;
      rate_percent?: number;
    } | null;
  };
  ledger_entries: Array<{
    id: number;
    entry_type: string;
    entry_type_display: string;
    entry_date: string;
    amount: number;
    rate_applied: number | null;
    notes: string | null;
  }>;
  status: string;
  status_display: string;
  calculated_at: string;
  payable_at: string | null;
  paid_at: string | null;
  payout_info: {
    status: string;
    payout_id: number | null;
    payout_code: string | null;
    paid_at: string | null;
  };
  clawback: {
    id: number;
    amount: number;
    reason: string;
    status: string;
    applied_to_payout_id: number | null;
    created_at: string;
  } | null;
  actions_available: {
    can_view_booking: boolean;
    can_view_payouts: boolean;
    can_edit: boolean;
    can_request_payout: boolean;
  };
}

export interface PartnerCommissionLedgerItem {
  id: number;
  entry_type: string;
  entry_type_display: string;
  entry_date: string;
  amount: number;
  rate_applied: number | null;
  period_type: string | null;
  period_year: number | null;
  period_quarter: number | null;
  period_month: number | null;
  booking: { id: number; booking_code: string } | null;
  notes: string | null;
}

export interface PartnerCommissionLedgerResponse {
  data: PartnerCommissionLedgerItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface PartnerQuarterlyTrueUpItem {
  id: number;
  period: { year: number; quarter: number };
  commission_rule: {
    id: number;
    rule_code: string;
    rule_name: string;
  };
  total_units: number;
  aggregate_base: number;
  slab_unlocked: {
    min_units?: number;
    max_units?: number | null;
    rate_percent?: number;
    flat_bonus?: number;
    extra_rate?: number;
  } | null;
  components: {
    base_commission_due: number;
    flat_bonus_due: number;
    extra_rate_bonus_due: number;
    campaign_bonuses_due: number;
    total_commission_due: number;
  };
  advances_paid: number;
  delta_amount: number;
  status: string;
  status_display: string;
  calculated_at: string;
  paid_at: string | null;
}

export interface PartnerQuarterlyTrueUpsResponse {
  data: PartnerQuarterlyTrueUpItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface PartnerCampaignBonusItem {
  id: number;
  campaign_code: string;
  name: string;
  description: string | null;
  bonus_type: string;
  bonus_value: number;
  applicability: string;
  min_units: number;
  start_date: string;
  end_date: string;
  earned_amount: number;
  applied_at: string | null;
  status: string;
}

export interface PartnerCampaignBonusesResponse {
  data: PartnerCampaignBonusItem[];
  total: number;
}

export interface PartnerCommissionFiltersResponse {
  projects: Array<{ id: number; name: string }>;
  statuses: Array<{ value: string; label: string }>;
  entry_types: Array<{ value: string; label: string }>;
  period_years: number[];
  bookings: Array<{ id: number; booking_code: string }>;
  campaigns: Array<{ id: number; name: string }>;
}

function buildSearchParams(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      sp.set(key, String(val));
    }
  }
  return sp.toString();
}

export const partnerCommissionApi = {
  getSummary: () =>
    apiClient.get<PartnerCommissionSummaryResponse>('/partner/commission/summary'),

  getFilters: () =>
    apiClient.get<PartnerCommissionFiltersResponse>('/partner/commission/filters'),

  listByBooking: (params: {
    search?: string;
    status?: string;
    project_id?: number;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = buildSearchParams(params);
    return apiClient.get<PartnerCommissionListResponse>(
      `/partner/commission/by-booking${qs ? `?${qs}` : ''}`,
    );
  },

  getDetail: (id: number | string) =>
    apiClient.get<PartnerCommissionDetailResponse>(`/partner/commission/by-booking/${id}`),

  listLedger: (params: {
    search?: string;
    entry_type?: string;
    booking_id?: number;
    period_year?: number;
    period_quarter?: number;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = buildSearchParams(params);
    return apiClient.get<PartnerCommissionLedgerResponse>(
      `/partner/commission/ledger${qs ? `?${qs}` : ''}`,
    );
  },

  listTrueUps: (params: {
    period_year?: number;
    period_quarter?: number;
    status?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = buildSearchParams(params);
    return apiClient.get<PartnerQuarterlyTrueUpsResponse>(
      `/partner/commission/true-ups${qs ? `?${qs}` : ''}`,
    );
  },

  listCampaigns: (params: { campaign_id?: number; status?: string }) => {
    const qs = buildSearchParams(params);
    return apiClient.get<PartnerCampaignBonusesResponse>(
      `/partner/commission/campaigns${qs ? `?${qs}` : ''}`,
    );
  },
};
