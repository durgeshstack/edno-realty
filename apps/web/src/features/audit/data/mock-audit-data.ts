import type { DropdownOption } from '@real-estate/shared';
import type { AuditLogItem, AuditRolePersona, LoginHistoryItem } from '../types';

export const AUDIT_ROLE_PERSONAS: AuditRolePersona[] = [
  { id: 1, role: 'super_admin', label: 'Super Admin (All Logs)', name: 'Super Admin', city_id: null },
  { id: 2, role: 'city_admin', label: 'City Admin (Assigned City)', name: 'City Admin', city_id: 1 },
  { id: 20, role: 'accountant', label: 'Accountant (Finance Logs Only)', name: 'Accountant', city_id: null },
  { id: 30, role: 'marketing', label: 'Marketing (No Audit Access)', name: 'Marketing', city_id: null },
];

export const AUDIT_USER_TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All User Types' },
  { value: 'user', label: 'Internal / Admin User' },
  { value: 'builder', label: 'Builder' },
  { value: 'partner', label: 'Partner' },
  { value: 'customer', label: 'Customer' },
  { value: 'system', label: 'System' },
];

export const AUDIT_ENTITY_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Entities' },
  { value: 'booking', label: 'Booking' },
  { value: 'partner', label: 'Partner' },
  { value: 'builder', label: 'Builder' },
  { value: 'project', label: 'Project' },
  { value: 'unit', label: 'Unit / Inventory' },
  { value: 'city', label: 'City' },
  { value: 'user', label: 'User' },
  { value: 'role', label: 'Role' },
  { value: 'partner_payout', label: 'Partner Payout' },
  { value: 'partner_commission', label: 'Partner Commission' },
  { value: 'builder_commission', label: 'Builder Commission' },
  { value: 'transaction', label: 'Transaction' },
  { value: 'commission_clawback', label: 'Clawback' },
  { value: 'audit_log', label: 'Audit Export' },
];

export const AUDIT_ACTION_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Actions' },
  { value: 'create', label: 'Create' },
  { value: 'update', label: 'Update' },
  { value: 'approve', label: 'Approve' },
  { value: 'reject', label: 'Reject' },
  { value: 'confirm', label: 'Confirm' },
  { value: 'crm_verify', label: 'CRM Verify' },
  { value: 'builder_confirm', label: 'Builder Confirm' },
  { value: 'pay', label: 'Pay' },
  { value: 'kyc_viewed', label: 'KYC Viewed' },
  { value: 'bank_details_viewed', label: 'Bank Details Viewed' },
  { value: 'permission_update', label: 'Permission Update' },
  { value: 'export', label: 'Export' },
];

export const INITIAL_AUDIT_LOGS: AuditLogItem[] = [];

export const INITIAL_LOGIN_HISTORY: LoginHistoryItem[] = [];
