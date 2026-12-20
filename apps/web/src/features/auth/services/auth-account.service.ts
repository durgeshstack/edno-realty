import type { ApiSuccessResponse } from '@real-estate/shared';
import type {
  ChangePasswordInput,
  ConfirmEmailChangeInput,
  ForgotPasswordInput,
  RequestEmailChangeInput,
  ResetPasswordInput,
} from '@real-estate/validation';
import { apiClient } from '@/lib/api-client';

export const authAccountService = {
  forgotPassword(input: ForgotPasswordInput) {
    return apiClient.post<ApiSuccessResponse<null>>('/auth/forgot-password', input, {
      skipAuth: true,
    });
  },

  resetPassword(input: ResetPasswordInput) {
    return apiClient.post<ApiSuccessResponse<null>>('/auth/reset-password', input, {
      skipAuth: true,
    });
  },

  changePassword(input: ChangePasswordInput) {
    return apiClient.post<ApiSuccessResponse<null>>('/auth/change-password', input);
  },

  requestEmailChange(input: RequestEmailChangeInput) {
    return apiClient.post<ApiSuccessResponse<{ expiresInMinutes: number }>>(
      '/auth/change-email/request',
      input,
    );
  },

  confirmEmailChange(input: ConfirmEmailChangeInput) {
    return apiClient.post<ApiSuccessResponse<{ email: string }>>(
      '/auth/change-email/confirm',
      input,
    );
  },
};
