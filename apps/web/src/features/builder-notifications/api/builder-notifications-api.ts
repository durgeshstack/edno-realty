import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export type BuilderNotificationPriority = 'urgent' | 'high' | 'medium' | 'normal';

export interface BuilderNotificationCountdown {
  deadline: string;
  days_remaining: number;
  hours_remaining: number;
}

export interface BuilderNotificationItem {
  id: number;
  type: string;
  type_display: string;
  title: string;
  message: string | null;
  reference_type: string | null;
  reference_id: number | null;
  link: string;
  priority: BuilderNotificationPriority;
  countdown: BuilderNotificationCountdown | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface BuilderNotificationsListResponse {
  data: BuilderNotificationItem[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  filters: {
    type: string;
    category: string;
    priority: string;
    read_status: string;
  };
}

export interface BuilderNotificationRecentResponse {
  notifications: BuilderNotificationItem[];
  unread_count: number;
  urgent_unread_count: number;
  total: number;
}

export interface BuilderNotificationUnreadCountResponse {
  unread_count: number;
  urgent_unread_count: number;
  badge_display: string;
}

export interface BuilderNotificationFiltersResponse {
  types: Array<{
    value: string;
    label: string;
    category: string;
    priority: BuilderNotificationPriority;
  }>;
  categories: Array<{ value: string; label: string }>;
  priorities: Array<{ value: string; label: string }>;
  read_statuses: Array<{ value: string; label: string }>;
}

export interface BuilderNotificationMutationResponse {
  id: number;
  is_read: boolean;
  read_at: string | null;
  unread_count: number;
  urgent_unread_count: number;
}

export const builderNotificationsApi = {
  list: async (params: {
    search?: string;
    type?: string;
    category?: string;
    priority?: string;
    read_status?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    limit?: number;
  }): Promise<BuilderNotificationsListResponse> => {
    const sp = new URLSearchParams();
    if (params.search) sp.set('search', params.search);
    if (params.type && params.type !== 'all') sp.set('type', params.type);
    if (params.category && params.category !== 'all') sp.set('category', params.category);
    if (params.priority && params.priority !== 'all') sp.set('priority', params.priority);
    if (params.read_status && params.read_status !== 'all') sp.set('read_status', params.read_status);
    if (params.date_from) sp.set('date_from', params.date_from);
    if (params.date_to) sp.set('date_to', params.date_to);
    sp.set('page', String(params.page ?? 1));
    sp.set('limit', String(params.limit ?? 20));
    const res = await apiClient.get<ApiSuccessResponse<BuilderNotificationsListResponse>>(
      `/builder/notifications?${sp.toString()}`,
    );
    return res.data;
  },

  getRecent: async (): Promise<BuilderNotificationRecentResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderNotificationRecentResponse>>(
      '/builder/notifications/recent',
    );
    return res.data;
  },

  getUnreadCount: async (): Promise<BuilderNotificationUnreadCountResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderNotificationUnreadCountResponse>>(
      '/builder/notifications/unread-count',
    );
    return res.data;
  },

  getFilters: async (): Promise<BuilderNotificationFiltersResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderNotificationFiltersResponse>>(
      '/builder/notifications/filters',
    );
    return res.data;
  },

  getDetail: async (id: number): Promise<BuilderNotificationItem> => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderNotificationItem>>(
      `/builder/notifications/${id}`,
    );
    return res.data;
  },

  markRead: async (id: number): Promise<BuilderNotificationMutationResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<BuilderNotificationMutationResponse>>(
      `/builder/notifications/${id}/read`,
    );
    return res.data;
  },

  markUnread: async (id: number): Promise<BuilderNotificationMutationResponse> => {
    const res = await apiClient.patch<ApiSuccessResponse<BuilderNotificationMutationResponse>>(
      `/builder/notifications/${id}/unread`,
    );
    return res.data;
  },

  markAllRead: async (): Promise<{
    marked_count: number;
    unread_count: number;
    urgent_unread_count: number;
    message: string;
  }> => {
    const res = await apiClient.post<
      ApiSuccessResponse<{
        marked_count: number;
        unread_count: number;
        urgent_unread_count: number;
        message: string;
      }>
    >('/builder/notifications/mark-all-read');
    return res.data;
  },
};
