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
  getProfile: () => apiClient.get<PartnerProfileResponse>('/partner/profile'),

  updateBasic: (name: string) =>
    apiClient.patch<{ name: string; message: string }>('/partner/profile/basic', { name }),

  sendEmailOtp: (new_email: string) =>
    apiClient.post<{ message: string; expires_in_seconds: number }>(
      '/partner/profile/email/send-otp',
      { new_email },
    ),

  verifyEmailOtp: (new_email: string, otp: string) =>
    apiClient.post<{ email: string; email_verified: boolean; message: string }>(
      '/partner/profile/email/verify-otp',
      { new_email, otp },
    ),

  sendMobileOtp: (new_mobile: string) =>
    apiClient.post<{ message: string; expires_in_seconds: number }>(
      '/partner/profile/mobile/send-otp',
      { new_mobile },
    ),

  verifyMobileOtp: (new_mobile: string, otp: string) =>
    apiClient.post<{ mobile: string; mobile_verified: boolean; message: string }>(
      '/partner/profile/mobile/verify-otp',
      { new_mobile, otp },
    ),

  updateBusiness: (payload: {
    business_name?: string;
    gstin?: string;
    business_address?: string;
    rera_agent_number?: string;
  }) => apiClient.patch<{ message: string }>('/partner/profile/business', payload),

  updateBank: (payload: {
    bank_name: string;
    account_holder: string;
    account_number: string;
    ifsc: string;
  }) => apiClient.patch<{ message: string; warning?: string }>('/partner/profile/bank', payload),

  downloadKyc: (docType: string) =>
    apiClient.get<{ signed_url: string; file_name: string }>(
      `/partner/profile/kyc/${docType}/download`,
    ),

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

  checkReferralCode: (code: string) =>
    apiClient.get<{ code: string; available: boolean; message: string }>(
      `/partner/profile/referral-code/check?code=${encodeURIComponent(code)}`,
    ),

  updateReferralCode: (new_referral_code: string) =>
    apiClient.patch<{ referral_code: string; message: string }>(
      '/partner/profile/referral-code',
      { new_referral_code },
    ),
};
