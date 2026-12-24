import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export type UnitStatus = 'available' | 'on_hold' | 'booked' | 'sold' | 'blocked';
export type ProposableUnitStatus = 'available' | 'on_hold' | 'blocked';
export type ChangeRequestType = 'price' | 'status' | 'new_unit' | 'removal';
export type ChangeRequestStatus =
  | 'pending'
  | 'verified'
  | 'rejected'
  | 'superseded'
  | 'cancelled';

export interface UnitChangeRequestItem {
  id: number;
  project_id: number;
  project_name?: string;
  project_code?: string;
  unit_id: number | null;
  unit_number: string;
  change_type: ChangeRequestType;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  status: ChangeRequestStatus;
  bulk_id: string | null;
  notes: string | null;
  rejection_reason: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  superseded_at: string | null;
  cancelled_at: string | null;
}

export interface BuilderInventoryUnitItem {
  id: number;
  unit_code: string;
  unit_number: string;
  floor: string | null;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: UnitStatus;
  project: { id: number; name: string; project_code: string };
  last_verified_at: string | null;
  updated_at: string;
  pending_changes: UnitChangeRequestItem[];
}

export interface BuilderUnitDetailResponse {
  id: number;
  unit_code: string;
  unit_number: string;
  floor: string | null;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: UnitStatus;
  project: { id: number; name: string; project_code: string };
  last_verified_at: string | null;
  booking_info: {
    booking_id: number;
    booking_code: string;
    booking_status: string;
  } | null;
  pending_changes: UnitChangeRequestItem[];
  change_history: UnitChangeRequestItem[];
}

export interface BuilderInventoryFiltersResponse {
  projects: Array<{ id: number; name: string; project_code: string }>;
  unit_statuses: Array<{ value: string; label: string }>;
  change_types: Array<{ value: string; label: string }>;
  change_statuses: Array<{ value: string; label: string }>;
}

export interface BuilderInventoryStatsResponse {
  builder_id: number;
  total_units: number;
  by_status: {
    available: number;
    on_hold: number;
    booked: number;
    sold: number;
    blocked: number;
  };
  pending_changes: {
    total: number;
    by_type: { price: number; status: number; new_unit: number; removal: number };
  };
  recent_changes: {
    verified_last_7_days: number;
    rejected_last_7_days: number;
  };
}

export const builderInventoryApi = {
  list: async (params: {
    project_id?: string;
    status?: string;
    pending_only?: boolean;
    search?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params.project_id && params.project_id !== 'all') sp.set('project_id', params.project_id);
    if (params.status && params.status !== 'all') sp.set('status', params.status);
    if (params.pending_only) sp.set('pending_only', 'true');
    if (params.search) sp.set('search', params.search);
    if (params.from) sp.set('from', params.from);
    if (params.to) sp.set('to', params.to);
    sp.set('page', String(params.page ?? 1));
    sp.set('limit', String(params.limit ?? 20));
    const res = await apiClient.get<
      ApiSuccessResponse<{
        units: BuilderInventoryUnitItem[];
        pagination: { page: number; limit: number; total: number; total_pages: number };
      }>
    >(`/builder/inventory?${sp.toString()}`);
    return res.data;
  },

  getFilters: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderInventoryFiltersResponse>>(
      '/builder/inventory/filters',
    );
    return res.data;
  },

  getStats: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderInventoryStatsResponse>>(
      '/builder/inventory/stats',
    );
    return res.data;
  },

  getUnitDetail: async (unitId: number) => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderUnitDetailResponse>>(
      `/builder/inventory/units/${unitId}`,
    );
    return res.data;
  },

  proposePriceChange: async (unitId: number, payload: { new_price: number; notes?: string }) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        change_request: UnitChangeRequestItem;
        superseded_previous: boolean;
        message: string;
      }>
    >(`/builder/inventory/units/${unitId}/price-change`, payload);
    return res.data;
  },

  proposeStatusChange: async (
    unitId: number,
    payload: { new_status: ProposableUnitStatus; notes?: string },
  ) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        change_request: UnitChangeRequestItem;
        superseded_previous: boolean;
        message: string;
      }>
    >(`/builder/inventory/units/${unitId}/status-change`, payload);
    return res.data;
  },

  proposeRemoval: async (unitId: number, payload: { notes?: string }) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        change_request: UnitChangeRequestItem;
        superseded_previous: boolean;
        message: string;
      }>
    >(`/builder/inventory/units/${unitId}/removal-request`, payload);
    return res.data;
  },

  proposeNewUnit: async (payload: {
    project_id: number;
    unit_number: string;
    floor: string;
    unit_type: string;
    area_sqft: number;
    price: number;
    status: ProposableUnitStatus;
    notes?: string;
  }) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ change_request: UnitChangeRequestItem; message: string }>
    >('/builder/inventory/new-unit', payload);
    return res.data;
  },

  proposeBulkPriceChange: async (payload: {
    items: Array<{ unit_id: number; new_price: number }>;
    notes?: string;
  }) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        bulk_id: string;
        succeeded_count: number;
        failed_count: number;
        message: string;
      }>
    >('/builder/inventory/bulk-price-change', payload);
    return res.data;
  },

  listChangeRequests: async (params: {
    project_id?: string;
    change_type?: string;
    status?: string;
    search?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }) => {
    const sp = new URLSearchParams();
    if (params.project_id && params.project_id !== 'all') sp.set('project_id', params.project_id);
    if (params.change_type && params.change_type !== 'all') sp.set('change_type', params.change_type);
    if (params.status && params.status !== 'all') sp.set('status', params.status);
    if (params.search) sp.set('search', params.search);
    if (params.from) sp.set('from', params.from);
    if (params.to) sp.set('to', params.to);
    sp.set('page', String(params.page ?? 1));
    sp.set('limit', String(params.limit ?? 20));
    const res = await apiClient.get<
      ApiSuccessResponse<{
        change_requests: UnitChangeRequestItem[];
        pagination: { page: number; limit: number; total: number; total_pages: number };
      }>
    >(`/builder/inventory/change-requests?${sp.toString()}`);
    return res.data;
  },

  cancelChangeRequest: async (requestId: number) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ change_request: UnitChangeRequestItem; message: string }>
    >(`/builder/inventory/change-requests/${requestId}/cancel`);
    return res.data;
  },
};
