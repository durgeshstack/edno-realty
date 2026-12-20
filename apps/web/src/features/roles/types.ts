export type PermissionAction =
  | 'view'
  | 'create'
  | 'update'
  | 'delete'
  | 'approve'
  | 'assign'
  | 'export'
  | 'configure';

export interface PermissionActionMeta {
  code: PermissionAction;
  label: string;
  shortLabel: string;
}

export interface PermissionModuleDef {
  module: string;
  label: string;
  actions: PermissionAction[];
}

export type RoleCategory = 'external' | 'internal';
export type RoleCreatedByType = 'system' | 'super_admin' | 'city_admin';

export interface RoleAssignedUser {
  id: number;
  employee_code: string;
  name: string;
  email: string;
  city_name: string | null;
  status: 'active' | 'inactive';
  last_login_at: string;
}

export interface RoleAuditLog {
  id: string;
  role_id: number;
  action:
    | 'create'
    | 'update'
    | 'permission_update'
    | 'delete'
    | 'deactivate'
    | 'activate'
    | 'clone';
  summary: string;
  actor: string;
  timestamp: string;
  added?: string[];
  removed?: string[];
}

export interface RoleRecord {
  id: number;
  name: string;
  slug: string;
  description: string;
  role_category: RoleCategory;
  created_by_type: RoleCreatedByType;
  is_system: boolean;
  is_active: boolean;
  /** Keys formatted as `${module}.${action}` */
  permissions: string[];
  users: RoleAssignedUser[];
  created_at: string;
  updated_at: string;
}

export interface PermissionDiffResult {
  currentCount: number;
  newCount: number;
  added: string[];
  removed: string[];
  unchangedCount: number;
  warnings: string[];
}
