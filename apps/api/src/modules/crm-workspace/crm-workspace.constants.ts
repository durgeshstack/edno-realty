export const ALL_CRM_ROLES = [
  'call_center_executive',
  'call_center_manager',
  'sales_executive',
  'sales_manager',
  'city_admin',
  'super_admin',
] as const;

export const CALL_CENTER_ROLES = [
  'call_center_executive',
  'call_center_manager',
  'city_admin',
  'super_admin',
] as const;

export const CALL_CENTER_MANAGER_ROLES = [
  'call_center_manager',
  'city_admin',
  'super_admin',
] as const;

export const SALES_ROLES = [
  'sales_executive',
  'sales_manager',
  'city_admin',
  'super_admin',
] as const;

export const SALES_MANAGER_ROLES = [
  'sales_manager',
  'city_admin',
  'super_admin',
] as const;

export const CRM_SLA_TARGET_MINUTES = 15;
export const CRM_SLA_WARNING_MINUTES = 12;

export const SOURCE_PRIORITY_ORDER: Record<string, { rank: number; label: string }> = {
  partner: { rank: 1, label: 'P1: Partner' },
  company_customer: { rank: 2, label: 'P2: Company' },
  marketing: { rank: 3, label: 'P3: Marketing' },
  customer_portal: { rank: 4, label: 'P4: Portal' },
  walk_in: { rank: 5, label: 'P5: Walk-in' },
};

export const CRM_MANUAL_STATUS_BLOCKLIST = new Set(['booking_completed', 'booking_verified']);
