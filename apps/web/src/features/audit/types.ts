import type { AuditUserType } from '@real-estate/shared';

export interface AuditLogItem {
  id: number;
  user_type: AuditUserType;
  user_id: number | null;
  user_name: string;
  user_role: string;
  user_email: string | null;
  entity_type: string;
  entity_id: number;
  entity_label: string;
  city_id: number | null;
  action: string;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  ip_address: string;
  user_agent: string;
  impersonator_id: number | null;
  impersonator_name: string | null;
  created_at: string;
}

export interface LoginHistoryItem {
  id: number;
  user_type: Exclude<AuditUserType, 'system'>;
  user_id: number;
  user_name: string;
  user_email: string;
  ip_address: string;
  user_agent: string;
  status: 'success' | 'failed';
  failure_reason: string | null;
  created_at: string;
}

export interface AuditRolePersona {
  id: number;
  role: 'super_admin' | 'city_admin' | 'accountant' | 'marketing';
  label: string;
  name: string;
  city_id: number | null;
}
