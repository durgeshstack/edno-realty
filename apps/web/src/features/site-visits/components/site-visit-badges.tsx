'use client';

import type { SiteVisitStatus } from '@real-estate/shared';
import { cn } from '@/lib/utils';

const STATUS_META: Record<SiteVisitStatus, { label: string; cls: string }> = {
  completed: {
    label: 'Completed',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  scheduled: {
    label: 'Scheduled',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'bg-destructive/15 text-destructive',
  },
  no_show: {
    label: 'No-show',
    cls: 'bg-muted text-muted-foreground',
  },
};

export function SiteVisitStatusBadge({ status }: { status: SiteVisitStatus | string }) {
  const meta = STATUS_META[status as SiteVisitStatus] ?? {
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
