import { LEAD_STATUSES, type DropdownOption } from '@real-estate/shared';

export const LEAD_STATUS_LABELS: Record<string, string> = {
  new: 'New',
  assigned: 'Assigned',
  first_call_completed: 'First Call Done',
  interested: 'Interested / Qualified',
  not_interested: 'Not Interested',
  follow_up: 'Follow-Up Scheduled',
  site_visit_scheduled: 'Site Visit Scheduled',
  site_visit_completed: 'Site Visit Completed',
  booking_completed: 'Booking Initiated',
  booking_verified: 'CRM Verified / Booked',
  commission_received: 'Commission Received',
  partner_paid: 'Partner Paid',
  lost: 'Lost / Unqualified',
  cancelled: 'Cancelled',
  duplicate: 'Duplicate',
  invalid: 'Invalid',
};

export const MANUAL_LEAD_STATUS_OPTIONS: DropdownOption<string>[] = LEAD_STATUSES.filter(
  (s) => s !== 'booking_completed' && s !== 'booking_verified',
).map((status) => ({
  value: status,
  label: LEAD_STATUS_LABELS[status] ?? status,
}));

export const SOURCE_FILTER_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Sources' },
  { value: 'partner', label: '1. Partner' },
  { value: 'company_customer', label: '2. Company' },
  { value: 'marketing', label: '3. Marketing' },
  { value: 'customer_portal', label: '4. Portal' },
  { value: 'walk_in', label: '5. Walk-in' },
];

export const TRANSFER_REASON_OPTIONS: DropdownOption<string>[] = [
  { value: 'SLA Escalation (15-min Breach Prevention)', label: 'SLA Escalation (15-min Breach Prevention)' },
  { value: 'Language / Locality Preference', label: 'Language / Locality Preference' },
  { value: 'Shift Handover', label: 'Shift Handover' },
  { value: 'Manager Rebalance', label: 'Manager Rebalance' },
];

export function formatLeadStatusLabel(status: string): string {
  return LEAD_STATUS_LABELS[status] ?? status.replace(/_/g, ' ');
}

export function getLeadStatusBadgeClass(status: string): string {
  if (
    status === 'booking_verified' ||
    status === 'site_visit_scheduled' ||
    status === 'site_visit_completed' ||
    status === 'interested' ||
    status === 'commission_received' ||
    status === 'partner_paid'
  ) {
    return 'bg-emerald-tint text-emerald-tint-foreground';
  }
  if (status === 'follow_up' || status === 'booking_completed' || status === 'duplicate') {
    return 'bg-gold-tint text-gold-tint-foreground';
  }
  if (status === 'lost' || status === 'cancelled' || status === 'invalid' || status === 'not_interested') {
    return 'bg-destructive/10 text-destructive';
  }
  return 'bg-portal-surface-low text-muted-foreground border border-border';
}

export function formatSlaDuration(minutesElapsed: number): string {
  if (minutesElapsed < 60) {
    return `${String(minutesElapsed).padStart(2, '0')}m`;
  }
  const h = Math.floor(minutesElapsed / 60);
  const m = minutesElapsed % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function getCrmInitials(name: string | null | undefined): string {
  if (!name) return 'CR';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CR';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>): void {
  if (typeof window === 'undefined') return;
  const escapeCell = (val: string | number | null | undefined) => {
    const str = String(val ?? '');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
