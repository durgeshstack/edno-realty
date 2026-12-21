import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type {
  BulkVerifyResult,
  InventoryChangeType,
  UnitChangeRequest,
  UnitStatus,
  VerifiedUnitRecord,
} from '../types';

export interface InventoryListResponse {
  units: VerifiedUnitRecord[];
  requests: UnitChangeRequest[];
}

export const inventoryApi = {
  list: async (): Promise<InventoryListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<InventoryListResponse>>('/inventory');
    return res.data;
  },
  propose: async (input: {
    unit_id: number;
    change_type: Extract<InventoryChangeType, 'price' | 'status'>;
    new_price?: number;
    new_status?: UnitStatus;
  }): Promise<UnitChangeRequest> => {
    const res = await apiClient.post<ApiSuccessResponse<UnitChangeRequest>>(
      '/inventory/requests',
      input,
    );
    return res.data;
  },
  verifySingle: async (id: number): Promise<InventoryListResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<InventoryListResponse>>(
      `/inventory/requests/${id}/verify`,
    );
    return res.data;
  },
  rejectSingle: async (id: number, reason: string): Promise<InventoryListResponse> => {
    const res = await apiClient.post<ApiSuccessResponse<InventoryListResponse>>(
      `/inventory/requests/${id}/reject`,
      { reason },
    );
    return res.data;
  },
  bulkVerify: async (ids: number[]): Promise<BulkVerifyResult> => {
    const res = await apiClient.post<ApiSuccessResponse<BulkVerifyResult>>(
      '/inventory/requests/bulk-verify',
      { ids },
    );
    return res.data;
  },
};
