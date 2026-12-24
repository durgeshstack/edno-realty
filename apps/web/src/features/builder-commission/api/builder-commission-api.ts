import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export type BuilderCommissionStatus = 'pending' | 'partial' | 'received' | 'reversed';

export interface BuilderCommissionItem {
  id: number;
  booking: {
    id: number;
    booking_code: string;
    booking_date: string | null;
    status: string;
    view_link: string;
  };
  project: {
    id: number;
    project_code: string;
    name: string;
  };
  calculation: {
    commission_percent: number;
    commission_percent_source: 'project' | 'builder_default';
    base_amount: number;
    base_type: 'agreement_value';
    commission_payable: number;
  };
  payment: {
    paid_to_company: number;
    tds_deducted: number;
    tds_rate_percent: number;
    net_cash_paid: number | null;
    outstanding: number;
    paid_on: string | null;
    payment_reference: string | null;
  };
  status: BuilderCommissionStatus;
  status_display: string;
  calculated_at: string;
  paid_at: string | null;
  reversal_info: {
    reason: string;
    reversed_at: string;
    reversal_amount: number;
    refund_note: string;
  } | null;
  actions_available: {
    can_view_booking: boolean;
    can_edit: false;
    can_enter_payment: false;
  };
}

export interface BuilderCommissionSummaryResponse {
  builder_id: number;
  total_payable: number;
  paid_to_company: number;
  outstanding: number;
  reversed: number;
  tds_deducted: number;
  net_cash_paid: number;
}

export interface BuilderCommissionFiltersResponse {
  projects: Array<{ id: number; name: string }>;
  statuses: Array<{ value: string; label: string }>;
}

function buildQs(params: {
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

export const builderCommissionApi = {
  getSummary: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderCommissionSummaryResponse>>(
      '/builder/commission/summary',
    );
    return res.data;
  },

  getFilters: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderCommissionFiltersResponse>>(
      '/builder/commission/filters',
    );
    return res.data;
  },

  list: async (params: Parameters<typeof buildQs>[0]) => {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        commissions: BuilderCommissionItem[];
        pagination: { page: number; limit: number; total: number; total_pages: number };
      }>
    >(`/builder/commission?${buildQs(params)}`);
    return res.data;
  },

  getDetail: async (id: number) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderCommissionItem>>(
      `/builder/commission/${id}`,
    );
    return res.data;
  },

  exportExcel: async (params: Parameters<typeof buildQs>[0]) => {
    const token = useAuthStore.getState().accessToken;
    const res = await fetch(`${getApiBaseUrl()}/builder/commission/export?${buildQs(params)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Failed to export commission records.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CommissionPayable_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};
