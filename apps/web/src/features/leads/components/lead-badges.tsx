'use client';

import type { LeadStatus } from '@real-estate/shared';
import { cn } from '@/lib/utils';

const STATUS_META: Record<LeadStatus, { label: string; cls: string }> = {
  new: { label: 'New', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  assigned: { label: 'Assigned', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  first_call_completed: {
    label: 'First Call Done',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  interested: {
    label: 'Interested',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  follow_up: {
    label: 'Follow-up',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  site_visit_scheduled: {
    label: 'Visit Scheduled',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  site_visit_completed: {
    label: 'Visit Completed',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  booking_completed: {
    label: 'Booking Completed',
    cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
  booking_verified: {
    label: 'Booking Verified',
    cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  },
  commission_received: {
    label: 'Commission Received',
    cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
  },
  partner_paid: {
    label: 'Partner Paid',
    cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
  },
  not_interested: {
    label: 'Not Interested',
    cls: 'bg-destructive/15 text-destructive',
  },
  lost: {
    label: 'Lost',
    cls: 'bg-destructive/15 text-destructive',
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'bg-destructive/15 text-destructive',
  },
  duplicate: {
    label: 'Duplicate',
    cls: 'bg-destructive/15 text-destructive',
  },
  invalid: {
    label: 'Invalid',
    cls: 'bg-destructive/15 text-destructive',
  },
};

export function LeadStatusBadge({ status }: { status: LeadStatus | string }) {
  const meta = STATUS_META[status as LeadStatus] ?? {
    label: status.replaceAll('_', ' '),
    cls: 'bg-muted text-muted-foreground',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        meta.cls,
      )}
    >
      {meta.label}
    </span>
  );
}

const SOURCE_LABELS: Record<string, string> = {
  partner: 'Partner',
  customer_portal: 'Portal',
  marketing: 'Marketing',
  walk_in: 'Walk-in',
  company_customer: 'Company',
};

export function LeadSourceBadge({ source }: { source: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-foreground">
      {SOURCE_LABELS[source] ?? source}
    </span>
  );
}

export function formatCurrencyInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
