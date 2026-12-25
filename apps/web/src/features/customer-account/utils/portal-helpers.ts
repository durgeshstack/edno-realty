import type { CustomerSiteVisitListItem } from '../api/customer-account.api';

export function getInitials(name: string | null | undefined): string {
  if (!name) return 'CU';
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function getShortDisplayName(name: string | null | undefined): string {
  if (!name) return 'Customer';
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? 'Customer';
  return `${parts[0]} ${parts[parts.length - 1]![0] ?? ''}.`;
}

export function formatPortalDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatPortalDateWithWeekday(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatPortalTime(timeStr: string | null | undefined): string {
  if (!timeStr) return '';
  const match = /^(\d{1,2}):(\d{2})/.exec(timeStr.trim());
  if (!match) return timeStr;
  const hour = Number(match[1]);
  const minute = match[2];
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(displayHour).padStart(2, '0')}:${minute} ${suffix}`;
}

export function formatPortalDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isUpcomingVisitStatus(status: string): boolean {
  return status === 'requested' || status === 'scheduled' || status === 'confirmed' || status === 'rescheduled';
}

export function isActiveEnquiryStatus(status: string): boolean {
  return status !== 'lost' && status !== 'booking_verified' && status !== 'closed';
}

export type DashboardEnquiryFilter =
  | 'all'
  | 'site_visit_scheduled'
  | 'under_review'
  | 'new'
  | 'booking_verified'
  | 'closed';

export const DASHBOARD_ENQUIRY_FILTERS: Array<{
  value: DashboardEnquiryFilter;
  label: string;
}> = [
  { value: 'all', label: 'All' },
  { value: 'site_visit_scheduled', label: 'Visit Scheduled' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'new', label: 'Submitted' },
  { value: 'booking_verified', label: 'Confirmed' },
  { value: 'closed', label: 'Closed' },
];

export function matchesEnquiryFilter(status: string, filter: DashboardEnquiryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'site_visit_scheduled') {
    return status === 'site_visit_scheduled' || status === 'site_visit_completed';
  }
  if (filter === 'under_review') {
    return (
      status === 'assigned' ||
      status === 'first_call_completed' ||
      status === 'interested' ||
      status === 'follow_up'
    );
  }
  if (filter === 'new') return status === 'new';
  if (filter === 'booking_verified') return status === 'booking_verified';
  if (filter === 'closed') return status === 'lost' || status === 'closed';
  return true;
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function formatIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Generates and downloads a real `.ics` calendar invite for a customer site visit.
 */
export function downloadSiteVisitIcs(visit: CustomerSiteVisitListItem): void {
  if (typeof window === 'undefined') return;

  const datePart = visit.scheduled_date.slice(0, 10);
  const timeMatch = visit.scheduled_time ? /^(\d{1,2}):(\d{2})/.exec(visit.scheduled_time) : null;
  const hh = timeMatch ? String(timeMatch[1]).padStart(2, '0') : '10';
  const mm = timeMatch ? timeMatch[2] : '30';

  const start = new Date(`${datePart}T${hh}:${mm}:00`);
  if (Number.isNaN(start.getTime())) return;
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  const summary = `EDNO Realty Site Visit — ${visit.project.name}`;
  const description = [
    `Site Visit Code: ${visit.site_visit_code}`,
    `Enquiry Code: ${visit.lead.lead_code}`,
    `Status: ${visit.status_display}`,
    'Zero online fees required. Guided tour coordinated by EDNO Realty.',
  ].join('\n');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EDNO Realty//Customer Portal//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${visit.site_visit_code}@ednorealty.com`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${visit.site_visit_code.toLowerCase()}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
