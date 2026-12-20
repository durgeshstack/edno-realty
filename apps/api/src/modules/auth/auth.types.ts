export interface UserWithRoleRow {
  id: string;
  employee_code: string;
  email: string;
  mobile: string;
  password_hash: string;
  first_name: string;
  last_name: string | null;
  role_id: string;
  role_slug: string;
  role_category: string;
  city_id: string | null;
  status: string;
  email_verified_at: Date | null;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}
