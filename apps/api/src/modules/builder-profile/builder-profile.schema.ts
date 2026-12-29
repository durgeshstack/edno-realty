import { z } from 'zod';

export const updateCompanyInfoSchema = z.object({
  name: z.string().trim().min(2, 'Company name must be at least 2 characters').max(200),
  type: z.enum(['international', 'national', 'regional', 'local']),
  rera_number: z.string().trim().max(50).nullable().optional(),
});

export const updateContactDetailsSchema = z.object({
  authorized_contact: z
    .string()
    .trim()
    .min(2, 'Authorized contact must be at least 2 characters')
    .max(100),
  contact_mobile: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Contact mobile must be a valid 10-digit Indian number'),
  contact_email: z.string().trim().email('Valid contact email is required').max(150),
});

export const sendLoginEmailOtpSchema = z.object({
  new_login_email: z.string().trim().email('Valid email is required').max(150),
});

export const verifyLoginEmailOtpSchema = z.object({
  new_login_email: z.string().trim().email('Valid email is required').max(150),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

export const resendVerificationSchema = z.object({
  type: z.literal('login_email').optional().default('login_email'),
});

export type UpdateCompanyInfoInput = z.infer<typeof updateCompanyInfoSchema>;
export type UpdateContactDetailsInput = z.infer<typeof updateContactDetailsSchema>;
export type SendLoginEmailOtpInput = z.infer<typeof sendLoginEmailOtpSchema>;
export type VerifyLoginEmailOtpInput = z.infer<typeof verifyLoginEmailOtpSchema>;
