import type { ApiSuccessResponse, ReportCode, ReportExportFormat } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type {
  ReportExportHistoryItem,
  ReportFilterState,
  SavedReportFilterItem,
} from '../types';

export interface ReportsStateResponse {
  saved_filters: SavedReportFilterItem[];
  export_history: ReportExportHistoryItem[];
}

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
