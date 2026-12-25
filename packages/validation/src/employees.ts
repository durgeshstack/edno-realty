import { z } from 'zod';
import { CITY_ADMIN_EMPLOYEE_ROLES } from '@real-estate/shared';

export const employeeRoleSchema = z.enum(CITY_ADMIN_EMPLOYEE_ROLES);

export const employeeListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  role: z
    .enum([...CITY_ADMIN_EMPLOYEE_ROLES, 'call_center', 'sales', 'all'])
    .optional()
    .default('all'),
  status: z
    .enum(['active', 'inactive', 'suspended', 'pending_setup', 'all'])
    .optional()
    .default('all'),
  show_deleted: z
    .preprocess((v) => v === true || v === 'true' || v === '1', z.boolean())
    .optional()
    .default(false),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort_by: z.enum(['name', 'created_at', 'last_login_at']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});

export type EmployeeListQueryInput = z.infer<typeof employeeListQuerySchema>;

export const createEmployeeSchema = z.object({
  first_name: z.string().trim().min(2, 'First name must be at least 2 characters').max(100),
  last_name: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().email('Valid email is required').max(255),
  mobile: z.string().trim().regex(/^\d{10}$/, 'Mobile must be exactly 10 digits'),
  role: employeeRoleSchema,
  manager_id: z.coerce.number().int().positive().nullable().optional().default(null),
  invite_expiry_hours: z.coerce.number().int().min(24).max(168).optional().default(48),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export const updateEmployeeSchema = z.object({
  first_name: z.string().trim().min(2, 'First name must be at least 2 characters').max(100),
  last_name: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().email('Valid email is required').max(255),
  mobile: z.string().trim().regex(/^\d{10}$/, 'Mobile must be exactly 10 digits'),
  manager_id: z.coerce.number().int().positive().nullable().optional().default(null),
});

export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;

export const updateEmployeeStatusSchema = z.object({
  status: z.enum(['active', 'inactive', 'suspended']),
  reason: z.string().trim().max(300).optional(),
});

export type UpdateEmployeeStatusInput = z.infer<typeof updateEmployeeStatusSchema>;

export const startImpersonationSchema = z.object({
  target_user_id: z.coerce.number().int().positive(),
  password: z.string().min(1, 'Password is required'),
});

export type StartImpersonationInput = z.infer<typeof startImpersonationSchema>;
