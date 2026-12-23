import type { ApiSuccessResponse, ReportCode, ReportExportFormat } from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import type {
  ReportDataPayload,
  ReportExportHistoryItem,
  ReportFilterState,
  SavedReportFilterItem,
} from '../types';

export interface ReportsStateResponse {
  saved_filters: SavedReportFilterItem[];
  export_history: ReportExportHistoryItem[];
}

export interface CityReportApiPayload extends ReportDataPayload {
  city: { id: number; name: string };
}

function buildCityReportParams(params: {
  from: string;
  to: string;
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  source?: string | null;
  status?: string | null;
}): URLSearchParams {
  const sp = new URLSearchParams();
  sp.set('from', params.from);
  sp.set('to', params.to);
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.sort_by) sp.set('sort_by', params.sort_by);
  if (params.sort_order) sp.set('sort_order', params.sort_order);
  if (params.source) sp.set('source', params.source);
  if (params.status) sp.set('status', params.status);
  return sp;
}

export const cityReportsApi = {
  getReport: async (
    reportCode: ReportCode,
    params: {
      from: string;
      to: string;
      page?: number;
      limit?: number;
      sort_by?: string;
      sort_order?: 'asc' | 'desc';
      source?: string | null;
      status?: string | null;
    },
  ): Promise<CityReportApiPayload> => {
    const sp = buildCityReportParams(params);
    const res = await apiClient.get<ApiSuccessResponse<CityReportApiPayload>>(
      `/city/reports/${reportCode}?${sp.toString()}`,
    );
    return res.data;
  },
  exportExcel: async (
    reportCode: ReportCode,
    params: {
      from: string;
      to: string;
      source?: string | null;
      status?: string | null;
    },
  ): Promise<string> => {
    const sp = buildCityReportParams(params);
    const token = useAuthStore.getState().accessToken;
    const response = await fetch(`${getApiBaseUrl()}/city/reports/${reportCode}/export?${sp.toString()}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      throw new Error('Failed to export city report');
    }
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const match = disposition.match(/filename="([^"]+)"/);
    const fileName = match?.[1] ?? `${reportCode.toLowerCase()}.xlsx`;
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
  },
  listSavedFilters: async (reportCode?: ReportCode): Promise<SavedReportFilterItem[]> => {
    const q = reportCode ? `?report_code=${encodeURIComponent(reportCode)}` : '';
    const res = await apiClient.get<ApiSuccessResponse<SavedReportFilterItem[]>>(
      `/city/saved-report-filters${q}`,
    );
    return res.data;
  },
  createSavedFilter: async (input: {
    report_code: ReportCode;
    filter_name: string;
    filter_config: Partial<ReportFilterState>;
    is_default: boolean;
  }): Promise<{ id: number; filter_name: string; is_default: boolean }> => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ id: number; filter_name: string; is_default: boolean }>
    >('/city/saved-report-filters', input);
    return res.data;
  },
  updateSavedFilter: async (
    id: number,
    input: { filter_name?: string; is_default?: boolean },
  ): Promise<{ id: number; filter_name: string; is_default: boolean }> => {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ id: number; filter_name: string; is_default: boolean }>
    >(`/city/saved-report-filters/${id}`, input);
    return res.data;
  },
  deleteSavedFilter: async (id: number): Promise<{ deleted: boolean }> => {
    const res = await apiClient.delete<ApiSuccessResponse<{ deleted: boolean }>>(
      `/city/saved-report-filters/${id}`,
    );
    return res.data;
  },
  listExportHistory: async (): Promise<ReportExportHistoryItem[]> => {
    const res = await apiClient.get<ApiSuccessResponse<ReportExportHistoryItem[]>>(
      '/city/report-export-history?limit=100',
    );
    return res.data;
  },
};

export const reportsApi = {
  getState: async (): Promise<ReportsStateResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<ReportsStateResponse>>('/reports/state');
    return res.data;
  },
  createFilter: async (input: {
    report_code: ReportCode;
    filter_name: string;
    filter_config: Partial<ReportFilterState>;
    is_default: boolean;
  }): Promise<{ created: { id: number; filter_name: string; is_default: boolean } } & ReportsStateResponse> => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ created: { id: number; filter_name: string; is_default: boolean } } & ReportsStateResponse>
    >('/reports/filters', input);
    return res.data;
  },
  updateFilter: async (
    id: number,
    input: { filter_name?: string; is_default?: boolean },
  ): Promise<ReportsStateResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<ReportsStateResponse>>(
      `/reports/filters/${id}`,
      input,
    );
    return res.data;
  },
  deleteFilter: async (id: number): Promise<ReportsStateResponse> => {
    const res = await apiClient.delete<ApiSuccessResponse<ReportsStateResponse>>(
      `/reports/filters/${id}`,
    );
    return res.data;
  },
  logExport: async (input: {
    report_code: ReportCode;
    export_format: ReportExportFormat;
    filters: Partial<ReportFilterState>;
    row_count: number;
    file_size_bytes: number;
  }): Promise<{ result: { id: number; file_name: string } } & ReportsStateResponse> => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ result: { id: number; file_name: string } } & ReportsStateResponse>
    >('/reports/exports', input);
    return res.data;
  },
};
