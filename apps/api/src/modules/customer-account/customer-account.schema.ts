import { z } from 'zod';
import { normalizeIndianMobile } from '../customer-enquiry/customer-enquiry.schema.js';
import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT } from './customer-account.constants.js';

export const customerLoginSendOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(150),
});

export const customerVerifyOtpSchema = z.object({
  otp_token: z.string().trim().min(16, 'Invalid verification token').max(128),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export const customerResendOtpSchema = z.object({
  otp_token: z.string().trim().min(16, 'Invalid verification token').max(128),
});

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const optionalString = z.preprocess((val) => {
  if (typeof val !== 'string') return undefined;
  const t = val.trim();
  if (!t || t.toLowerCase() === 'all') return undefined;
  return t;
}, z.string().max(120).optional());

const optionalDate = z.preprocess((val) => {
  if (typeof val !== 'string' || !val.trim()) return undefined;
  return val.trim();
}, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional());

const optionalPosInt = z.preprocess((val) => {
  if (val === undefined || val === null || val === '' || val === 'all') return undefined;
  return val;
}, z.coerce.number().int().positive().optional());

export const listEnquiriesQuerySchema = z.object({
  search: optionalString,
  status: optionalString,
  project_id: optionalPosInt,
  date_from: optionalDate,
  date_to: optionalDate,
  sort_by: z.enum(['created_at', 'status']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
});

export type ListEnquiriesQuery = z.infer<typeof listEnquiriesQuerySchema>;

export const listSiteVisitsQuerySchema = z.object({
  search: optionalString,
  status: optionalString,
  project_id: optionalPosInt,
  date_from: optionalDate,
  date_to: optionalDate,
  sort_by: z.enum(['scheduled_date', 'created_at']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
});

export type ListSiteVisitsQuery = z.infer<typeof listSiteVisitsQuerySchema>;

export const updateCustomerProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(100, 'Name must be 100 characters or fewer')
      .optional(),
    mobile: z
      .string()
      .trim()
      .transform(normalizeIndianMobile)
      .refine((v) => /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit Indian mobile number')
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.mobile !== undefined, {
    message: 'Provide at least name or mobile to update.',
  });

export type UpdateCustomerProfileInput = z.infer<typeof updateCustomerProfileSchema>;

export const changeEmailSendOtpSchema = z.object({
  new_email: z.string().trim().toLowerCase().email('Enter a valid email address').max(150),
});
