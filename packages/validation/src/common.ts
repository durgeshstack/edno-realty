import { z } from 'zod';
import { DEFAULT_PAGINATION } from '@real-estate/shared';

export const uuidSchema = z.string().uuid('Invalid identifier format');

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Please provide a valid email address')
  .max(255, 'Email must not exceed 255 characters');

export const passwordSchema = z
  .string()
  .min(6, 'Password must be at least 6 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const INDIAN_GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const INDIAN_PAN_REGEX = /^[A-Z]{5}\d{4}[A-Z]$/;
export const INDIAN_IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const BANK_ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;
export const INDIAN_PINCODE_REGEX = /^[1-9]\d{5}$/;

/**
 * Normalizes an Indian mobile number input by stripping spaces, hyphens, parentheses,
 * and dots, and removing an optional leading +91 / 0091 / 91 / 0 prefix when followed
 * by 10 digits. Non-digit characters other than formatting separators are preserved
 * so strict regex validation rejects letters and malformed symbols instead of silently
 * stripping them.
 */
export function normalizeIndianMobile(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (/^\+91\d{10}$/.test(cleaned)) return cleaned.slice(3);
  if (/^0091\d{10}$/.test(cleaned)) return cleaned.slice(4);
  if (/^91\d{10}$/.test(cleaned)) return cleaned.slice(2);
  if (/^0\d{10}$/.test(cleaned)) return cleaned.slice(1);
  return cleaned;
}

export const indianMobileSchema = z.preprocess(
  (val) => (typeof val === 'string' ? normalizeIndianMobile(val) : val),
  z
    .string({ required_error: 'Mobile number is required', invalid_type_error: 'Mobile number must be a string' })
    .regex(INDIAN_MOBILE_REGEX, 'Enter a valid 10-digit Indian mobile number starting with 6-9'),
);

export const indianGstinSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim().toUpperCase() : val),
  z
    .string({ required_error: 'GSTIN is required' })
    .regex(INDIAN_GSTIN_REGEX, 'Enter a valid 15-character GSTIN (e.g. 08AAACA1234A1Z5)'),
);

export const optionalIndianGstinSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim().toUpperCase() : val),
  z
    .string()
    .refine(
      (v) => v === '' || INDIAN_GSTIN_REGEX.test(v),
      'Enter a valid 15-character GSTIN (e.g. 08AAACA1234A1Z5)',
    )
    .optional()
    .default(''),
);

export const indianPanSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim().toUpperCase() : val),
  z
    .string({ required_error: 'PAN is required' })
    .regex(INDIAN_PAN_REGEX, 'Enter a valid 10-character PAN (e.g. AAACA1234A)'),
);

export const indianIfscSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim().toUpperCase() : val),
  z
    .string({ required_error: 'IFSC code is required' })
    .regex(INDIAN_IFSC_REGEX, 'Enter a valid 11-character IFSC code (e.g. HDFC0001234)'),
);

export const bankAccountNumberSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim().replace(/[\s-]/g, '') : val),
  z
    .string({ required_error: 'Bank account number is required' })
    .regex(BANK_ACCOUNT_NUMBER_REGEX, 'Bank account number must be 9 to 18 digits'),
);

export const indianPincodeSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim() : val),
  z
    .string({ required_error: 'Pincode is required' })
    .regex(INDIAN_PINCODE_REGEX, 'Enter a valid 6-digit Indian pincode'),
);

export const nonEmptyStringSchema = (label = 'Field', max = 255) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must not exceed ${max} characters`);

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGINATION.PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(DEFAULT_PAGINATION.MAX_LIMIT)
    .default(DEFAULT_PAGINATION.LIMIT),
});

export const sortQuerySchema = z.object({
  sortBy: z.string().trim().min(1).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const listQuerySchema = paginationQuerySchema.merge(sortQuerySchema).extend({
  search: z.string().trim().max(200).optional(),
});

export const idParamSchema = z.object({
  id: uuidSchema,
});

export const dropdownOptionSchema = z.object({
  value: z.union([z.string(), z.number()]),
  label: z.string(),
  disabled: z.boolean().optional(),
  description: z.string().optional(),
  extra: z.record(z.unknown()).optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type SortQuery = z.infer<typeof sortQuerySchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;
export type IdParam = z.infer<typeof idParamSchema>;
