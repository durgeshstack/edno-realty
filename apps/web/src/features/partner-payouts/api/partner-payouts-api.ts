import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, getAccessToken, getApiBaseUrl } from '@/lib/api-client';

export interface PartnerPayoutSummaryResponse {
  partner_id: number;
  available_for_payout: number;
  payable_commission: number;
  clawback_pending: number;
  pending_payout: number;
  total_paid: number;
  total_payouts_count: number;
  min_payout_amount: number;
  tds_rate_percent: number;
  can_request_payout: boolean;
  request_payout_blocked_reason: string | null;
  request_payout_blocked_message: string | null;
  active_pending_payout: { id: number; payout_code: string; status: string } | null;
  bank_details: {
    bank_name: string | null;
    account_holder: string | null;
    account_number: string;
    ifsc: string | null;
    verified: boolean;
  };
  bank_details_complete: boolean;
  itemized_preview: Array<{
    commission_id: number;
    booking_code: string;
    project_name: string;
    amount: number;
  }>;
}

export interface PartnerPayoutListItem {
  id: number;
  payout_code: string;
  total_payable: number;
  clawback_deduction: number;
  tds_deduction: number;
  net_amount: number;
  status: string;
  status_display: string;
  requested_at: string;
  approved_at: string | null;
  paid_at: string | null;
  payment_mode: string | null;
  payment_reference: string | null;
}

export interface PartnerPayoutListResponse {
  data: PartnerPayoutListItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface PartnerPayoutDetailResponse {
  id: number;
  payout_code: string;
  status: string;
  status_display: string;
  total_payable: number;
  clawback_deduction: number;
  tds_deduction: number;
  tds_rate_percent: number;
  net_amount: number;
  timeline: {
    requested_at: string;
    approved_at: string | null;
    paid_at: string | null;
    cancelled_at: string | null;
  };
  bank_details: {
    bank_name: string | null;
    account_holder: string | null;
    account_number: string;
    ifsc: string | null;
  };
  payment_details: {
    payment_mode: string | null;
    payment_reference: string | null;
    payout_date: string | null;
  } | null;
  itemized_commissions: Array<{
    commission_id: number | null;
    true_up_id: number | null;
    source_type: string;
    booking_code: string;
    project_name: string;
    agreement_value: number;
    commission_amount: number;
  }>;
  clawback_details: Array<{
    id: number;
    booking_code: string | null;
    amount: number;
    reason: string;
  }>;
  notes: string | null;
  cancellation_reason: string | null;
  downloads: {
    receipt_url: string;
    statement_url: string;
  };
  actions_available: {
    can_cancel: boolean;
    can_download_receipt: boolean;
    can_download_statement: boolean;
    can_edit: boolean;
  };
}

export interface PartnerPayoutFiltersResponse {
  statuses: Array<{ value: string; label: string }>;
}

export const partnerPayoutsApi = {
  getSummary: async (): Promise<PartnerPayoutSummaryResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerPayoutSummaryResponse>>(
      '/partner/payouts/summary',
    );
    return res.data;
  },

  getFilters: async (): Promise<PartnerPayoutFiltersResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerPayoutFiltersResponse>>(
      '/partner/payouts/filters',
    );
    return res.data;
  },

  list: async (params: {
    search?: string;
    status?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }): Promise<PartnerPayoutListResponse> => {
    const sp = new URLSearchParams();
    if (params.search) sp.set('search', params.search);
    if (params.status) sp.set('status', params.status);
    if (params.date_from) sp.set('date_from', params.date_from);
    if (params.date_to) sp.set('date_to', params.date_to);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    const res = await apiClient.get<ApiSuccessResponse<PartnerPayoutListResponse>>(
      `/partner/payouts${qs ? `?${qs}` : ''}`,
    );
    return res.data;
  },

  requestPayout: async (notes?: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ id: number; payout_code: string; message: string }>
    >('/partner/payouts', {
      notes: notes?.trim() || undefined,
    });
    return res.data;
  },

  getDetail: async (id: number | string): Promise<PartnerPayoutDetailResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerPayoutDetailResponse>>(
      `/partner/payouts/${id}`,
    );
    return res.data;
  },

  cancelPayout: async (id: number | string, reason?: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ id: number; status: string; message: string; available_for_payout: number }>
    >(`/partner/payouts/${id}/cancel`, { reason: reason?.trim() || undefined });
    return res.data;
  },

  downloadPdf: async (id: number | string, kind: 'receipt' | 'statement', payoutCode: string) => {
    const url = `${getApiBaseUrl()}/partner/payouts/${id}/${kind}`;
    const token = getAccessToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(url, { credentials: 'include', headers });
    if (!res.ok) {
      let message = 'Failed to download PDF';
      try {
        const body = (await res.json()) as { error?: { message?: string }; message?: string };
        message = body.error?.message ?? body.message ?? message;
      } catch {
        // ignore parse error
      }
      throw new Error(message);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const suffix = payoutCode.replace(/^PAYOUT-/, '');
    link.href = objectUrl;
    link.download =
      kind === 'receipt' ? `PAYOUT-RECEIPT-${suffix}.pdf` : `PAYOUT-STATEMENT-${suffix}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  },
};
