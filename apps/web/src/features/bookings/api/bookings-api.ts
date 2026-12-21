import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';
import type {
  BookingDocType,
  BookingRecord,
  BookingUnitOption,
  CancellationCategory,
} from '../types';

export interface BookingsListResponse {
  bookings: BookingRecord[];
  units: BookingUnitOption[];
}

export const bookingsApi = {
  list: async (): Promise<BookingsListResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<BookingsListResponse>>('/bookings');
    return res.data;
  },
  create: async (input: {
    lead_id: number;
    project_id: number;
    unit_id: number;
    partner_id: number | null;
    booking_date: string;
    booking_amount: number;
    total_value: number;
    agreement_value: number;
    sales_exec_id: number | null;
    call_center_exec_id: number | null;
    notes: string;
  }): Promise<BookingRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BookingRecord>>('/bookings', input);
    return res.data;
  },
  edit: async (
    id: number,
    input: {
      booking_amount: number;
      agreement_value: number;
      notes: string;
      call_center_exec_id: number | null;
    },
  ): Promise<BookingRecord> => {
    const res = await apiClient.patch<ApiSuccessResponse<BookingRecord>>(`/bookings/${id}`, input);
    return res.data;
  },
  builderConfirm: async (id: number, notes?: string): Promise<BookingRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BookingRecord>>(
      `/bookings/${id}/builder-confirm`,
      { notes },
    );
    return res.data;
  },
  crmVerify: async (id: number, notes?: string): Promise<BookingRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BookingRecord>>(
      `/bookings/${id}/crm-verify`,
      { notes },
    );
    return res.data;
  },
  reject: async (id: number, reason: string): Promise<BookingRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BookingRecord>>(`/bookings/${id}/reject`, {
      reason,
    });
    return res.data;
  },
  cancel: async (
    id: number,
    category: CancellationCategory,
    reason: string,
  ): Promise<BookingRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BookingRecord>>(`/bookings/${id}/cancel`, {
      category,
      reason,
    });
    return res.data;
  },
  uploadDocument: async (
    id: number,
    docType: BookingDocType,
    fileName: string,
  ): Promise<BookingRecord> => {
    const res = await apiClient.post<ApiSuccessResponse<BookingRecord>>(
      `/bookings/${id}/documents`,
      { doc_type: docType, file_name: fileName },
    );
    return res.data;
  },
  deleteDocument: async (id: number, docId: number): Promise<BookingRecord> => {
    const res = await apiClient.delete<ApiSuccessResponse<BookingRecord>>(
      `/bookings/${id}/documents/${docId}`,
    );
    return res.data;
  },
};
