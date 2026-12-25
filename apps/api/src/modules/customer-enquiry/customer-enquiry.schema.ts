import { z } from 'zod';
import {
  SITE_VISIT_MAX_DAYS_AHEAD,
  SITE_VISIT_MAX_HOUR,
  SITE_VISIT_MIN_DAYS_AHEAD,
  SITE_VISIT_MIN_HOUR,
} from './customer-enquiry.constants.js';

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidSiteVisitDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return false;

  const target = new Date(Date.UTC(y, m - 1, d));
  if (
    target.getUTCFullYear() !== y ||
    target.getUTCMonth() !== m - 1 ||
    target.getUTCDate() !== d
  ) {
    return false;
  }

  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.round((target.getTime() - todayUtc) / 86_400_000);
  return diffDays >= SITE_VISIT_MIN_DAYS_AHEAD && diffDays <= SITE_VISIT_MAX_DAYS_AHEAD;
}

export function isValidSiteVisitTime(timeStr: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (minute < 0 || minute > 59) return false;
  if (hour < SITE_VISIT_MIN_HOUR || hour > SITE_VISIT_MAX_HOUR) return false;
  if (hour === SITE_VISIT_MAX_HOUR && minute > 0) return false;
  return true;
}

const baseFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(100, 'Name must be 100 characters or fewer'),
  mobile: z
    .string()
    .trim()
    .transform(normalizeIndianMobile)
    .refine((val) => /^[6-9]\d{9}$/.test(val), 'Enter a valid 10-digit Indian mobile number'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(150),
  notes: z.string().trim().max(1000, 'Message cannot exceed 1000 characters').optional().default(''),
  project_id: z.coerce.number().int().positive('Project is required'),
  consent_given: z.literal(true, {
    errorMap: () => ({
      message: 'Please accept the privacy policy and contact consent to continue',
    }),
  }),
  referral_code: z
    .string()
    .trim()
    .max(50)
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toUpperCase() : undefined)),
  honeypot: z.string().optional().default(''),
});

export const enquirySendOtpSchema = baseFormSchema;
export type EnquirySendOtpInput = z.infer<typeof enquirySendOtpSchema>;

export const siteVisitSendOtpSchema = baseFormSchema.extend({
  preferred_date: z
    .string()
    .trim()
    .refine(isValidSiteVisitDate, 'Preferred date must be between tomorrow and 30 days from today'),
  preferred_time: z
    .string()
    .trim()
    .refine(isValidSiteVisitTime, 'Preferred time must be between 09:00 AM and 06:00 PM'),
  visit_mode: z.enum(['in_person', 'live_video']).optional().default('in_person'),
});
export type SiteVisitSendOtpInput = z.infer<typeof siteVisitSendOtpSchema>;

export const verifyOtpSchema = z.object({
  otp_token: z.string().trim().min(16, 'Invalid verification token').max(128),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;

export const resendOtpSchema = z.object({
  otp_token: z.string().trim().min(16, 'Invalid verification token').max(128),
});
export type ResendOtpInput = z.infer<typeof resendOtpSchema>;
