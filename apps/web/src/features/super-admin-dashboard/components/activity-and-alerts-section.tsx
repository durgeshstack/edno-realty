import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BadgeIndianRupee,
  Bell,
  Building2,
  CheckCircle2,
  Info,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '../utils/dashboard-utils';
import type { ActivityFeedItem, AlertsPayload } from '../types';

const ACTIVITY_META: Record<
  ActivityFeedItem['type'],
  { icon: typeof UserPlus; wrapperClass: string }
> = {
  partner_registered: {
    icon: UserPlus,
    wrapperClass: 'border-border bg-muted/60 text-foreground',
  },
  builder_onboarded: {
    icon: Building2,
    wrapperClass: 'border-border bg-muted/60 text-foreground',
  },
  project_approved: {
    icon: CheckCircle2,
    wrapperClass: 'border-success/25 bg-success/10 text-success',
  },
  booking_confirmed: {
    icon: CheckCircle2,
    wrapperClass: 'border-success/25 bg-success/10 text-success',
  },
  commission_received: {
    icon: BadgeIndianRupee,
    wrapperClass: 'border-success/25 bg-success/10 text-success',
  },
  payout_approved: {
    icon: Wallet,
    wrapperClass: 'border-warning/25 bg-warning/10 text-warning',
  },
};

interface AlertItemConfig {
  id: string;
  severity: 'warning' | 'destructive' | 'info';
  count: number;
  title: string;
  actionLabel: string;
  href: string;
}

const ALERT_STYLE: Record<
  AlertItemConfig['severity'],
  { icon: typeof AlertTriangle; badgeClass: string; iconClass: string; rowClass: string }
> = {
  warning: {
    icon: AlertTriangle,
    badgeClass: 'bg-warning/15 text-warning',
    iconClass: 'text-warning',
    rowClass: 'border-warning/25 bg-warning/5 hover:bg-warning/10',
  },
  destructive: {
    icon: AlertCircle,
    badgeClass: 'bg-destructive/15 text-destructive',
    iconClass: 'text-destructive',
    rowClass: 'border-destructive/25 bg-destructive/5 hover:bg-destructive/10',
  },
  info: {
    icon: Info,
    badgeClass: 'bg-primary/10 text-primary',
    iconClass: 'text-primary',
    rowClass: 'border-border bg-muted/30 hover:bg-muted/60',
  },
};

interface AlertsWidgetProps {
  alerts: AlertsPayload;
}

export function AlertsWidget({ alerts }: AlertsWidgetProps) {
  const alertItems: AlertItemConfig[] = [
    {
      id: 'projects_pending_approval',
      severity: 'warning',
      count: alerts.projects_pending_approval,
      title: `${alerts.projects_pending_approval} projects pending approval`,
      actionLabel: 'Review',
      href: '/super-admin/projects?status=pending_approval',
    },
    {
      id: 'partners_pending_approval',
      severity: 'destructive',
      count: alerts.partners_pending_approval,
      title: `${alerts.partners_pending_approval} partners pending approval`,
      actionLabel: 'Verify',
      href: '/super-admin/partners?status=pending',
    },
    {
      id: 'builder_commission_pending',
      severity: 'info',
      count: alerts.builder_commission_pending,
      title: `${alerts.builder_commission_pending} builder commissions pending`,
      actionLabel: 'Inspect',
      href: '/super-admin/finance/builder-commissions?status=pending',
    },
    {
      id: 'payouts_pending',
      severity: 'info',
      count: alerts.payouts_pending,
      title: `${alerts.payouts_pending} payouts pending`,
      actionLabel: 'Process',
      href: '/super-admin/finance/payouts?status=pending',
    },
    {
      id: 'sla_breached_leads',
      severity: 'destructive',
      count: alerts.sla_breached_leads,
      title: `${alerts.sla_breached_leads} SLA breached leads`,
      actionLabel: 'Escalate',
      href: '/super-admin/leads?sla_breached=true',
    },
  ];

  const totalPendingAlerts = alertItems.reduce((sum, item) => sum + item.count, 0);

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
            <Bell className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>Alerts & Notifications</CardTitle>
            <CardDescription>5 pending action categories</CardDescription>
          </div>
        </div>

        {totalPendingAlerts > 0 ? (
          <span className="inline-flex items-center rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-destructive">
            {totalPendingAlerts} pending
          </span>
        ) : null}
      </CardHeader>

      <CardContent className="flex-1 pt-4 md:pt-5">
        {totalPendingAlerts === 0 ? (
          <div className="rounded-xl border border-success/25 bg-success/5 py-10 text-center">
            <p className="text-sm font-semibold text-success">All caught up! 🎉</p>
            <p className="mt-1 text-xs text-muted-foreground">
              No pending approvals, payouts, or SLA breaches right now.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {alertItems.map((alert) => {
              const style = ALERT_STYLE[alert.severity];
              const Icon = style.icon;
              return (
                <Link
                  key={alert.id}
                  href={alert.href}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors',
                    style.rowClass,
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card',
                        style.iconClass,
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="truncate text-sm font-medium text-foreground">
                      {alert.title}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
                        style.badgeClass,
                      )}
                    >
                      {alert.count}
                    </span>
                    <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                      {alert.actionLabel}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface ActivityFeedCardProps {
  activities: ActivityFeedItem[];
}

export function ActivityFeedCard({ activities }: ActivityFeedCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
            <Activity className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>Activity Feed</CardTitle>
            <CardDescription>
              Last 20 merged platform events (click Refresh in top bar for latest)
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="divide-y divide-border pt-2 md:pt-2">
        {activities.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No activity yet</p>
        ) : (
          activities.map((item) => {
            const meta = ACTIVITY_META[item.type];
            const Icon = meta.icon;
            return (
              <Link
                key={item.id}
                href={item.link}
                className="-mx-2 flex flex-col gap-2 rounded-lg px-2 py-3.5 transition-colors first:mt-2 hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                      meta.wrapperClass,
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                </div>

                <span className="shrink-0 pl-12 text-xs tabular-nums text-muted-foreground sm:pl-0">
                  {formatRelativeTime(item.timestamp)}
                </span>
              </Link>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
