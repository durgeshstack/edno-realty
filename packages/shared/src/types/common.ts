/**
 * Standard dropdown option contract used across the entire platform.
 */
export interface DropdownOption<TValue extends string | number = string> {
  value: TValue;
  label: string;
  disabled?: boolean;
  description?: string;
  extra?: Record<string, unknown>;
}

/**
 * RBAC foundation types (roles & permissions).
 * Business-specific roles/permissions can extend these when modules are implemented.
 */
export type SystemRole = 'super_admin' | 'admin' | 'manager' | 'agent' | 'user';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  permissions: string[];
  isActive: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  expiresIn: string;
}
