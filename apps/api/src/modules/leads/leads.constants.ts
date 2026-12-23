import type { LeadAssignmentQueue } from '@real-estate/shared';

export const QUEUE_ALLOWED_ROLES: Record<LeadAssignmentQueue, readonly string[]> = {
  call_center: ['call_center_manager', 'call_center_executive'],
  sales: ['sales_manager', 'sales_executive'],
};

export const ALL_ASSIGNABLE_LEAD_ROLES = [
  'call_center_manager',
  'call_center_executive',
  'sales_manager',
  'sales_executive',
] as const;

export const ROLE_TO_QUEUE: Record<string, LeadAssignmentQueue> = {
  call_center_manager: 'call_center',
  call_center_executive: 'call_center',
  sales_manager: 'sales',
  sales_executive: 'sales',
};
