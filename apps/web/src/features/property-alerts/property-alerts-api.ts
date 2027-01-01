import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export interface SubscribePropertyAlertPayload {
  email: string;
  name?: string;
  mobile?: string | null;
  city_id: number;
  property_type?: string | null;
  locality?: string | null;
  budget_min?: number | null;
  budget_max?: number | null;
}

export async function subscribePropertyAlert(payload: SubscribePropertyAlertPayload) {
  const res = await apiClient.post<
    ApiSuccessResponse<{
      subscription: {
        id: number;
        email: string;
        mobile: string | null;
        city_id: number;
        property_type: string | null;
        locality: string | null;
        is_active: boolean;
      };
      message: string;
    }>
  >('/public/property-alerts', payload, { skipAuth: true });
  return res.data;
}

export async function unsubscribePropertyAlert(token: string) {
  const res = await apiClient.get<ApiSuccessResponse<{ email: string; message: string }>>(
    '/public/property-alerts/unsubscribe',
    { skipAuth: true, params: { token } },
  );
  return res.data;
}
