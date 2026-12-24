import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface PartnerNotificationItem {
  id: number;
  type: string;
  type_display: string;
  title: string;
  message: string | null;
  reference_type: string | null;
  reference_id: number | null;
  link: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface PartnerNotificationsListResponse {
  data: PartnerNotificationItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

export interface PartnerNotificationsRecentResponse {
  notifications: PartnerNotificationItem[];
  unread_count: number;
  total: number;
}

export interface PartnerNotificationFiltersResponse {
  types: Array<{ value: string; label: string; category: string }>;
  categories: Array<{ value: string; label: string }>;
  read_statuses: Array<{ value: string; label: string }>;
}

export const partnerNotificationsApi = {
  list: async (params: {
    search?: string;
    category?: string;
    read_status?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }): Promise<PartnerNotificationsListResponse> => {
    const sp = new URLSearchParams();
    if (params.search) sp.set('search', params.search);
    if (params.category) sp.set('category', params.category);
    if (params.read_status) sp.set('read_status', params.read_status);
    if (params.date_from) sp.set('date_from', params.date_from);
    if (params.date_to) sp.set('date_to', params.date_to);
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    const res = await apiClient.get<ApiSuccessResponse<PartnerNotificationsListResponse>>(
      `/partner/notifications${qs ? `?${qs}` : ''}`,
    );
    return res.data;
  },

  getRecent: async (): Promise<PartnerNotificationsRecentResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerNotificationsRecentResponse>>(
      '/partner/notifications/recent',
    );
    return res.data;
  },

  getUnreadCount: async () => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ unread_count: number; badge_display: string }>
    >('/partner/notifications/unread-count');
    return res.data;
  },

  getFilters: async (): Promise<PartnerNotificationFiltersResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerNotificationFiltersResponse>>(
      '/partner/notifications/filters',
    );
    return res.data;
  },

  markRead: async (id: number) => {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ id: number; is_read: boolean; unread_count: number }>
    >(`/partner/notifications/${id}/read`, {});
    return res.data;
  },

  markUnread: async (id: number) => {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ id: number; is_read: boolean; unread_count: number }>
    >(`/partner/notifications/${id}/unread`, {});
    return res.data;
  },

  markAllRead: async () => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ marked_count: number; unread_count: number; message: string }>
    >('/partner/notifications/mark-all-read', {});
    return res.data;
  },
};
