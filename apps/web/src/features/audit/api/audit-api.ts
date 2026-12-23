import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import type { AuditLogItem, LoginHistoryItem } from '../types';

export interface AuditStateResponse {
  audit_logs: AuditLogItem[];
  login_history: LoginHistoryItem[];
}

export interface CityAuditListResponse {
  city: { id: number; name: string };
  data: AuditLogItem[];
  pagination: { current_page: number; per_page: number; total: number; total_pages: number };
}

export interface CityLoginHistoryResponse {
  city: { id: number; name: string };
  data: LoginHistoryItem[];
  pagination: { current_page: number; per_page: number; total: number; total_pages: number };
}

function buildAuditParams(params: Record<string, string | number | boolean | undefined>): URLSearchParams {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== 'all' && v !== false) {
      sp.set(k, String(v));
    }
  });
  return sp;
}

async function downloadCityAuditExcel(path: string, fallbackName: string): Promise<string> {
  const token = useAuthStore.getState().accessToken;
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new Error('Failed to export Excel');
  }
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const fileName = match?.[1] ?? fallbackName;
  const blob = await response.blob();
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  return fileName;
}

export const cityAuditApi = {
  listAuditLogs: async (params: Record<string, string | number | boolean | undefined>) => {
    const sp = buildAuditParams(params);
    const res = await apiClient.get<ApiSuccessResponse<CityAuditListResponse>>(
      `/city/audit-logs?${sp.toString()}`,
    );
    return res.data;
  },
  getEntityTrail: async (entityType: string, entityId: number) => {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        entity_type: string;
        entity_id: number;
        entity_label: string;
        city_id: number;
        total_actions: number;
        entries: AuditLogItem[];
      }>
    >(`/city/audit-logs/entity/${encodeURIComponent(entityType)}/${entityId}`);
    return res.data;
  },
  getUserTrail: async (userType: string, userId: number, page = 1) => {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        user_type: string;
        user_id: number;
        user_name: string;
        total_actions: number;
        entries: AuditLogItem[];
        pagination: { current_page: number; per_page: number; total: number; total_pages: number };
      }>
    >(`/city/audit-logs/user/${encodeURIComponent(userType)}/${userId}?page=${page}&limit=50`);
    return res.data;
  },
  listLoginHistory: async (params: Record<string, string | number | boolean | undefined>) => {
    const sp = buildAuditParams(params);
    const res = await apiClient.get<ApiSuccessResponse<CityLoginHistoryResponse>>(
      `/city/login-history?${sp.toString()}`,
    );
    return res.data;
  },
  exportAuditLogsExcel: async (params: Record<string, string | number | boolean | undefined>) => {
    const sp = buildAuditParams(params);
    return downloadCityAuditExcel(`/city/audit-logs/export?${sp.toString()}`, 'AuditLogs.xlsx');
  },
  exportLoginHistoryExcel: async (params: Record<string, string | number | boolean | undefined>) => {
    const sp = buildAuditParams(params);
    return downloadCityAuditExcel(`/city/login-history/export?${sp.toString()}`, 'LoginHistory.xlsx');
  },
};

export const auditApi = {
  list: async (): Promise<AuditStateResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<AuditStateResponse>>('/audit');
    return res.data;
  },
  recordExport: async (input: {
    entity_type: 'audit_log' | 'login_history';
    file_name: string;
    row_count: number;
  }): Promise<{ logged: boolean }> => {
    const res = await apiClient.post<ApiSuccessResponse<{ logged: boolean }>>(
      '/audit/export-record',
      input,
    );
    return res.data;
  },
};
