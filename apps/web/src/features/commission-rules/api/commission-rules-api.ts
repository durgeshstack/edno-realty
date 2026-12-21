import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type {
  BuilderCommissionConfig,
  CampaignBonus,
  CommissionAuditLog,
  CommissionRule,
  CommissionSettings,
  CommissionSlab,
  ProjectCommissionOverride,
} from '../types';

export interface CommissionRulesStateResponse {
  rules: CommissionRule[];
  campaigns: CampaignBonus[];
  settings: CommissionSettings;
  builder_commissions: BuilderCommissionConfig[];
  project_overrides: ProjectCommissionOverride[];
  audit_logs: CommissionAuditLog[];
}

export const commissionRulesApi = {
  list: async (): Promise<CommissionRulesStateResponse> => {
    const res =
      await apiClient.get<ApiSuccessResponse<CommissionRulesStateResponse>>('/commission-rules');
    return res.data;
  },
  create: async (input: {
    rule_name: string;
    project_id: number;
    partner_category: string;
    commission_base_type: string;
    custom_commission_base: number | null;
    evaluation_period: string;
    slab_calculation_type: string;
    effective_from: string;
    effective_to: string | null;
    notes: string;
    slabs: Omit<CommissionSlab, 'id'>[];
  }): Promise<{ created: { id: number; rule_code: string } } & CommissionRulesStateResponse> => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ created: { id: number; rule_code: string } } & CommissionRulesStateResponse>
    >('/commission-rules', input);
    return res.data;
  },
  update: async (
    id: number,
    input: { rule_name?: string; effective_to?: string | null; notes?: string },
  ): Promise<CommissionRulesStateResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<CommissionRulesStateResponse>>(
      `/commission-rules/${id}`,
      input,
    );
    return res.data;
  },
  clone: async (
    id: number,
    input: { rule_name: string; effective_from: string; effective_to: string | null },
  ): Promise<{ created: { id: number; rule_code: string } } & CommissionRulesStateResponse> => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ created: { id: number; rule_code: string } } & CommissionRulesStateResponse>
    >(`/commission-rules/${id}/clone`, input);
    return res.data;
  },
  toggle: async (id: number): Promise<CommissionRulesStateResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<CommissionRulesStateResponse>>(
      `/commission-rules/${id}/toggle`,
    );
    return res.data;
  },
  deactivate: async (id: number, reason: string): Promise<CommissionRulesStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<CommissionRulesStateResponse>>(
      `/commission-rules/${id}/deactivate`,
      { reason },
    );
    return res.data;
  },
  createCampaign: async (input: {
    name: string;
    description: string;
    start_date: string;
    end_date: string;
    project_id: number | null;
    partner_category: string | null;
    property_type: string | null;
    min_units: number;
    bonus_type: string;
    bonus_value: number;
    applicability: string;
  }): Promise<{ createdId: number } & CommissionRulesStateResponse> => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ createdId: number } & CommissionRulesStateResponse>
    >('/commission-rules/campaigns', input);
    return res.data;
  },
  updateCampaign: async (
    id: number,
    input: Record<string, unknown>,
  ): Promise<CommissionRulesStateResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<CommissionRulesStateResponse>>(
      `/commission-rules/campaigns/${id}`,
      input,
    );
    return res.data;
  },
  deactivateCampaign: async (id: number, reason: string): Promise<CommissionRulesStateResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<CommissionRulesStateResponse>>(
      `/commission-rules/campaigns/${id}/deactivate`,
      { reason },
    );
    return res.data;
  },
  saveSettings: async (input: CommissionSettings): Promise<CommissionRulesStateResponse> => {
    const res = await apiClient.put<ApiSuccessResponse<CommissionRulesStateResponse>>(
      '/commission-rules/settings',
      input,
    );
    return res.data;
  },
  updateBuilderDefault: async (
    builderId: number,
    defaultCommissionPercent: number,
  ): Promise<CommissionRulesStateResponse> => {
    const res = await apiClient.put<ApiSuccessResponse<CommissionRulesStateResponse>>(
      `/commission-rules/builders/${builderId}`,
      { default_commission_percent: defaultCommissionPercent },
    );
    return res.data;
  },
  updateProjectOverride: async (
    projectId: number,
    builderCommissionPercent: number | null,
  ): Promise<CommissionRulesStateResponse> => {
    const res = await apiClient.put<ApiSuccessResponse<CommissionRulesStateResponse>>(
      `/commission-rules/projects/${projectId}`,
      { builder_commission_percent: builderCommissionPercent },
    );
    return res.data;
  },
};
