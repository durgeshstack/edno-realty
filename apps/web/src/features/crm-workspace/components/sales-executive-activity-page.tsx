'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Building2,
  Calendar,
  CalendarCheck,
  LayoutDashboard,
  ListFilter,
  Phone,
  RefreshCw,
  User,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { cn } from '@/lib/utils';
import { fetchSeActivityFeed } from '../api/sales-executive-dashboard.api';
import { formatIstTimestamp, formatRelativeTime } from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';

const ALLOWED_ROLES = ['sales_executive'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/sales' },
  { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/sales-executive/leads' },
  { id: 'today-visits', label: 'Site Visits', icon: CalendarCheck, href: '/crm/sales-executive/site-visits' },
  { id: 'new-leads', label: 'First Contact Queue', icon: Phone, href: '/crm/sales-executive/leads?status=assigned' },
  { id: 'bookings', label: 'Bookings', icon: Building2, href: '/crm/sales-executive/bookings' },
  { id: 'activity', label: 'Activity Feed', icon: Activity, href: '/crm/sales-executive/activity' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/sales-executive/account' },
];

export function SalesExecutiveActivityPage() {
  const [refreshing, setRefreshing] = React.useState(false);

  const activityQuery = useQuery({
    queryKey: ['se-dash', 'activity'],
    queryFn: () => fetchSeActivityFeed(false),
    staleTime: 30 * 1000,
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchSeActivityFeed(true);
      await activityQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const events = activityQuery.data?.events ?? [];

  return (
    <CrmShell
      workspaceTag="Sales"
      roleLabel="Sales Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="activity"
      headerTitle="Activity Feed"
      headerBadge={
        <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
          {events.length} recent events
        </span>
      }
      headerActions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleRefresh()}
          disabled={refreshing || activityQuery.isFetching}
          className="h-9 gap-1.5 bg-card text-xs font-semibold"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', (refreshing || activityQuery.isFetching) && 'animate-spin')} />
          Refresh
        </Button>
      }
    >
      {() => (
        <Card className="border-border bg-card shadow-card">
          <CardContent className="p-5">
            {activityQuery.isLoading ? (
              <div className="flex min-h-[200px] items-center justify-center">
                <LoadingState label="Loading activity feed..." />
              </div>
            ) : activityQuery.isError ? (
              <ErrorState
                title="Unable to load activity"
                description="Could not fetch your recent sales activity. Please try again."
                onRetry={() => void activityQuery.refetch()}
              />
            ) : events.length === 0 ? (
              <EmptyState
                title="No recent activity"
                description="Calls, site visits, bookings, and status changes you make will appear here."
              />
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {events.map((ev, idx) => (
                  <li key={`${ev.type}-${ev.timestamp}-${idx}`} className="flex items-center gap-3 px-4 py-3.5 text-xs">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background">
                      {ev.icon === 'phone' ? (
                        <Phone className="h-3.5 w-3.5 text-emerald-verified" />
                      ) : ev.icon === 'calendar' ? (
                        <Calendar className="h-3.5 w-3.5 text-gold-bronze" />
                      ) : ev.icon === 'building' ? (
                        <Building2 className="h-3.5 w-3.5 text-emerald-verified" />
                      ) : ev.icon === 'user-plus' ? (
                        <UserPlus className="h-3.5 w-3.5 text-gold-bronze" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5 text-foreground" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">{ev.title}</p>
                      <p className="text-muted-foreground">{ev.description}</p>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] text-muted-foreground">
                      <p className="text-foreground">{formatRelativeTime(ev.timestamp)}</p>
                      <p>{formatIstTimestamp(ev.timestamp)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </CrmShell>
  );
}
