import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type { AuditLogItem, LoginHistoryItem } from '../types';

export interface AuditStateResponse {
  audit_logs: AuditLogItem[];
  login_history: LoginHistoryItem[];
}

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
