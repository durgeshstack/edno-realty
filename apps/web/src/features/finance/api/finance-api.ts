import type {
  AccountType,
  AccountingTransactionRecord,
  ApiSuccessResponse,
  ChartOfAccountRecord,
  LedgerEntryRecord,
} from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type {
  BuilderCommissionItem,
  ClawbackItem,
  FinanceSettings,
  PartnerCommissionItem,
  PartnerPayoutItem,
  PayoutAllocationItem,
  PayoutClawbackAllocationItem,
  PayoutPaymentMode,
  QuarterlyTrueUpItem,
} from '../types';

export interface FinanceStateResponse {
  accounts: ChartOfAccountRecord[];
  transactions: AccountingTransactionRecord[];
  entries: LedgerEntryRecord[];
  partner_commissions: PartnerCommissionItem[];
  quarterly_true_ups: QuarterlyTrueUpItem[];
  builder_commissions: BuilderCommissionItem[];
  payouts: PartnerPayoutItem[];
  payout_allocations: PayoutAllocationItem[];
  payout_clawback_allocations: PayoutClawbackAllocationItem[];
  clawbacks: ClawbackItem[];
  settings: FinanceSettings;
}

export const financeApi = {
  getState: async (): Promise<FinanceStateResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<FinanceStateResponse>>('/finance/state');
    return res.data;
  },
  requestPayout: async (input: {
    partner_id: number;
    notes: string;
    selected_commission_ids?: number[];
    selected_true_up_ids?: number[];
    idempotency_key?: string;
  }): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      '/finance/payouts/request',
      input,
    );
    return res.data;
  },
  approvePayout: async (id: number): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      `/finance/payouts/${id}/approve`,
    );
    return res.data;
  },
  markPaid: async (
    id: number,
    input: {
      payment_mode: PayoutPaymentMode;
      payment_reference: string;
      payout_date: string;
      notes: string;
      idempotency_key?: string;
    },
  ): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      `/finance/payouts/${id}/mark-paid`,
      input,
    );
    return res.data;
  },
  cancelPayout: async (id: number, reason: string): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      `/finance/payouts/${id}/cancel`,
      { reason },
    );
    return res.data;
  },
  reverseTransaction: async (id: number, reason: string): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      `/finance/transactions/${id}/reverse`,
      { reason },
    );
    return res.data;
  },
  createManualAdjustment: async (input: {
    description: string;
    debit_account_code: string;
    credit_account_code: string;
    amount: number;
    date: string;
  }): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      '/finance/transactions/manual',
      input,
    );
    return res.data;
  },
  createAccount: async (input: {
    account_code: string;
    account_name: string;
    account_type: AccountType;
    account_subtype: string;
  }): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      '/finance/accounts',
      input,
    );
    return res.data;
  },
  receiveBuilderCommission: async (
    id: number,
    input: {
      received_amount: number;
      tds_deducted: number;
      received_date: string;
      payment_reference: string;
    },
  ): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      `/finance/builder-commissions/${id}/receive`,
      input,
    );
    return res.data;
  },
  reverseBuilderCommission: async (id: number, reason: string): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      `/finance/builder-commissions/${id}/reverse`,
      { reason },
    );
    return res.data;
  },
  markClawbackManualInvoice: async (
    id: number,
    invoiceNumber: string,
    notes: string,
  ): Promise<FinanceStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<FinanceStateResponse>>(
      `/finance/clawbacks/${id}/manual-invoice`,
      { invoice_number: invoiceNumber, notes },
    );
    return res.data;
  },
  saveSettings: async (input: FinanceSettings): Promise<FinanceStateResponse> => {
    const res = await apiClient.put<ApiSuccessResponse<FinanceStateResponse>>(
      '/finance/settings',
      input,
    );
    return res.data;
  },
};
