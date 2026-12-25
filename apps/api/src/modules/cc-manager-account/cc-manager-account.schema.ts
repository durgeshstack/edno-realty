import { z } from 'zod';
import { CCM_NOTIFICATIONS_DEFAULT_LIMIT, CCM_NOTIFICATIONS_MAX_LIMIT } from './cc-manager-account.constants.js';

export const ccmAccountIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const ccmUpdateBasicProfileSchema = z.object({
  first_name: z.string().trim().min(2, 'First name must be at least 2 characters').max(100),
  last_name: z.string().trim().max(100).optional().default(''),
});

export const ccmEmailSendOtpSchema = z.object({
  new_email: z.string().trim().email('Please enter a valid email address').max(180),
});

export const ccmEmailVerifyOtpSchema = z.object({
  new_email: z.string().trim().email('Please enter a valid email address').max(180),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export const ccmMobileSendOtpSchema = z.object({
  new_mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
});

export const ccmMobileVerifyOtpSchema = z.object({
  new_mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export const ccmChangePasswordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required'),
  new_password: z.string().min(1, 'New password is required').max(128),
  confirm_password: z.string().min(1, 'Confirm password is required').max(128),
});

export const ccmConfirm2faSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code'),
});

export const ccmDisable2faSchema = z.object({
  password: z.string().min(1, 'Password is required'),
  code: z.string().trim().min(6, 'Verification code or backup code is required').max(20),
});

export const ccmRegenerateBackupCodesSchema = z.object({
  password: z.string().min(1, 'Password is required'),
});

export const ccmLoginHistoryQuerySchema = z.object({
  status: z.enum(['success', 'failed', 'all']).optional().default('all'),
  failure_reason: z.string().trim().max(80).optional().default('all'),
  ip_address: z.string().trim().max(64).optional(),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
});

export const ccmNotificationsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  type: z.string().trim().max(60).optional().default('all'),
  category: z
    .enum(['leads', 'followups', 'site_visits', 'bookings', 'account', 'all'])
    .optional()
    .default('all'),
  read_status: z.enum(['read', 'unread', 'all']).optional().default('all'),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce
    .number()
    .int()
    .positive()
    .max(CCM_NOTIFICATIONS_MAX_LIMIT)
    .optional()
    .default(CCM_NOTIFICATIONS_DEFAULT_LIMIT),
});
