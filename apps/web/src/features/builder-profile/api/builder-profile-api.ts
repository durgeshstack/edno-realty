import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient } from '@/lib/api-client';

export type BuilderType = 'international' | 'national' | 'regional' | 'local';

export interface BuilderProfileResponse {
  id: number;
  builder_code: string;
  name: string;
  type: BuilderType;
  gstin: string | null;
  pan: string | null;
  rera_number: string | null;
  status: string;
  onboarded_at: string | null;
  contacts: {
    authorized_contact: string;
    contact_mobile: string;
    contact_email: string;
    login_email: string;
    login_email_verified: boolean;
    email_verified_at: string | null;
  };
  agreement: {
    uploaded: boolean;
    file_name: string | null;
    signed_at: string | null;
  };
  mapped_cities: Array<{
    id: number;
    name: string;
    state_code: string;
    mapped_since: string | null;
  }>;
  security: {
    twofa_enabled: boolean;
    password_changed_at: string | null;
    last_login_at: string | null;
    last_login_ip: string | null;
  };
}

export const builderProfileApi = {
  getProfile: async () => {
    const res = await apiClient.get<ApiSuccessResponse<BuilderProfileResponse>>('/builder/profile');
    return res.data;
  },

  updateCompany: async (payload: {
    name: string;
    type: BuilderType;
    rera_number: string | null;
  }) => {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ profile: BuilderProfileResponse; message: string }>
    >('/builder/profile/company', payload);
    return res.data;
  },

  updateContacts: async (payload: {
    authorized_contact: string;
    contact_mobile: string;
    contact_email: string;
  }) => {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ profile: BuilderProfileResponse; message: string }>
    >('/builder/profile/contacts', payload);
    return res.data;
  },

  sendLoginEmailOtp: async (new_login_email: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ sent_to: string; expires_in_seconds: number; message: string }>
    >('/builder/profile/login-email/send-otp', { new_login_email });
    return res.data;
  },

  verifyLoginEmailOtp: async (new_login_email: string, otp: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ login_email: string; message: string }>
    >('/builder/profile/login-email/verify-otp', { new_login_email, otp });
    return res.data;
  },

  downloadAgreement: async () => {
    const res = await apiClient.get<
      ApiSuccessResponse<{
        signed_url: string;
        expires_in: number;
        file_name: string;
        uploaded_at: string | null;
      }>
    >('/builder/profile/agreement/download');
    return res.data;
  },

  resendVerification: async () => {
    const res = await apiClient.post<ApiSuccessResponse<{ sent: boolean; message: string }>>(
      '/builder/profile/resend-verification',
      { type: 'login_email' },
    );
    return res.data;
  },
};
