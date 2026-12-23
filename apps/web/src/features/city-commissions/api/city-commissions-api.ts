import type {
  ApiSuccessResponse,
  CityBuilderCommissionListItem,
  CityBuilderCommissionsStats,
  CityCampaignBonusItem,
  CityCommissionRuleListItem,
  CityPartnerCommissionListItem,
  CityPartnerCommissionsStats,
  CityQuarterlyTrueUpItem,
} from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

export interface CityPaginatedList<T> {
  data: T[];
  city: { id: number; name: string; state_code?: string };
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

async function downloadExcel(path: string, filename: string) {
  const token = useAuthStore.getState().accessToken;
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method: 'GET',
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Export failed');
  const blob = await response.blob();
  const downloadUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(downloadUrl);
}

export const cityCommissionsApi = {
  listBuilderCommissions: async (
    params: Record<string, unknown>,
  ): Promise<CityPaginatedList<CityBuilderCommissionListItem>> => {
    const res = await apiClient.get<
      ApiSuccessResponse<CityPaginatedList<CityBuilderCommissionListItem>>
    >('/city/builder-commissions', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },
  builderCommissionsStats: async (): Promise<CityBuilderCommissionsStats> => {
    const res = await apiClient.get<ApiSuccessResponse<CityBuilderCommissionsStats>>(
      '/city/builder-commissions/stats',
    );
    return res.data;
  },
  exportBuilderCommissions: () =>
    downloadExcel(
      '/city/builder-commissions/export',
      `BuilderCommissions_${new Date().toISOString().slice(0, 10)}.xls`,
    ),

  listPartnerCommissions: async (
    params: Record<string, unknown>,
  ): Promise<CityPaginatedList<CityPartnerCommissionListItem>> => {
    const res = await apiClient.get<
      ApiSuccessResponse<CityPaginatedList<CityPartnerCommissionListItem>>
    >('/city/partner-commissions', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },
  partnerCommissionsStats: async (): Promise<CityPartnerCommissionsStats> => {
    const res = await apiClient.get<ApiSuccessResponse<CityPartnerCommissionsStats>>(
      '/city/partner-commissions/stats',
    );
    return res.data;
  },
  exportPartnerCommissions: () =>
    downloadExcel(
      '/city/partner-commissions/export',
      `PartnerCommissions_${new Date().toISOString().slice(0, 10)}.xls`,
    ),

  listRules: async (
    params: Record<string, unknown>,
  ): Promise<CityPaginatedList<CityCommissionRuleListItem>> => {
    const res = await apiClient.get<
      ApiSuccessResponse<CityPaginatedList<CityCommissionRuleListItem>>
    >('/city/commission-rules', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },
  exportRules: () =>
    downloadExcel(
      '/city/commission-rules/export',
      `CommissionRules_${new Date().toISOString().slice(0, 10)}.xls`,
    ),

  listTrueUps: async (
    params: Record<string, unknown>,
  ): Promise<CityPaginatedList<CityQuarterlyTrueUpItem>> => {
    const res = await apiClient.get<
      ApiSuccessResponse<CityPaginatedList<CityQuarterlyTrueUpItem>>
    >('/city/quarterly-true-ups', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },

  listCampaigns: async (
    params: Record<string, unknown>,
  ): Promise<CityPaginatedList<CityCampaignBonusItem>> => {
    const res = await apiClient.get<
      ApiSuccessResponse<CityPaginatedList<CityCampaignBonusItem>>
    >('/city/campaign-bonuses', {
      params: params as Record<string, string | number | boolean | undefined | null>,
    });
    return res.data;
  },
};
