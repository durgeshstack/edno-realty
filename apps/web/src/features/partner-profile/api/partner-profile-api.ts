import type { ApiSuccessResponse } from '@real-estate/shared';
import { apiClient, getApiBaseUrl } from '@/lib/api-client';

export interface PartnerProfileResponse {
  id: number;
  partner_code: string;
  referral_code: string;
  share_link: string;
  referral_code_changed_at: string | null;
  referral_code_next_change_allowed_at: string | null;
  category: string;
  category_display: string;
  name: string;
  status: string;
  status_display: string;
  email: string | null;
  mobile: string;
  email_verified: boolean;
  mobile_verified: boolean;
  pan: string | null;
  pan_verified: boolean;
  kyc_status: string;
  kyc_status_display: string;
  kyc_documents: {
    pan_image_url: string | null;
    aadhaar_image_url: string | null;
    business_proof_url: string | null;
    rera_cert_url: string | null;
    uploaded_at: string | null;
  };
  bank_details: {
    bank_name: string | null;
    account_holder: string | null;
    account_number: string;
    ifsc: string | null;
    verified: boolean;
  };
  business_info: {
    business_name: string | null;
    gstin: string | null;
    business_address: string | null;
    rera_agent_number: string | null;
  } | null;
  mapped_cities: Array<{
    id: number;
    name: string;
    state_code: string;
    mapped_since: string | null;
  }>;
  approved_at: string | null;
  actions_available: {
    can_edit_basic_info: boolean;
    can_change_email: boolean;
    can_change_mobile: boolean;
    can_edit_business_info: boolean;
    can_edit_bank_details: boolean;
    can_reupload_kyc: boolean;
    can_customize_referral_code: boolean;
    can_edit_pan: boolean;
    can_edit_category: boolean;
    can_edit_partner_code: boolean;
    can_change_city_mapping: boolean;
  };
}

export const partnerProfileApi = {
  getProfile: async (): Promise<PartnerProfileResponse> => {
    const res = await apiClient.get<ApiSuccessResponse<PartnerProfileResponse>>('/partner/profile');
    return res.data;
  },

  updateBasic: async (name: string) => {
    const res = await apiClient.patch<ApiSuccessResponse<{ name: string; message: string }>>(
      '/partner/profile/basic',
      { name },
    );
    return res.data;
  },

  sendEmailOtp: async (new_email: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ message: string; expires_in_seconds: number }>
    >('/partner/profile/email/send-otp', { new_email });
    return res.data;
  },

  verifyEmailOtp: async (new_email: string, otp: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ email: string; email_verified: boolean; message: string }>
    >('/partner/profile/email/verify-otp', { new_email, otp });
    return res.data;
  },

  sendMobileOtp: async (new_mobile: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ message: string; expires_in_seconds: number }>
    >('/partner/profile/mobile/send-otp', { new_mobile });
    return res.data;
  },

  verifyMobileOtp: async (new_mobile: string, otp: string) => {
    const res = await apiClient.post<
      ApiSuccessResponse<{ mobile: string; mobile_verified: boolean; message: string }>
    >('/partner/profile/mobile/verify-otp', { new_mobile, otp });
    return res.data;
  },

  updateBusiness: async (payload: {
    business_name?: string;
    gstin?: string;
    business_address?: string;
    rera_agent_number?: string;
  }) => {
    const res = await apiClient.patch<ApiSuccessResponse<{ message: string }>>(
      '/partner/profile/business',
      payload,
    );
    return res.data;
  },

  updateBank: async (payload: {
    bank_name: string;
    account_holder: string;
    account_number: string;
    ifsc: string;
  }) => {
    const res = await apiClient.patch<ApiSuccessResponse<{ message: string; warning?: string }>>(
      '/partner/profile/bank',
      payload,
    );
    return res.data;
  },

  downloadKyc: async (docType: string) => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ signed_url: string; file_name: string }>
    >(`/partner/profile/kyc/${docType}/download`);
    return res.data;
  },

  reuploadKyc: async (docType: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${getApiBaseUrl()}/partner/profile/kyc/${docType}/reupload`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    if (!res.ok) {
      throw new Error('Failed to upload KYC document');
    }
    return res.json();
  },

  checkReferralCode: async (code: string) => {
    const res = await apiClient.get<
      ApiSuccessResponse<{ code: string; available: boolean; message: string }>
    >(`/partner/profile/referral-code/check?code=${encodeURIComponent(code)}`);
    return res.data;
  },

  updateReferralCode: async (new_referral_code: string) => {
    const res = await apiClient.patch<
      ApiSuccessResponse<{ referral_code: string; message: string }>
    >('/partner/profile/referral-code', { new_referral_code });
    return res.data;
  },
};
