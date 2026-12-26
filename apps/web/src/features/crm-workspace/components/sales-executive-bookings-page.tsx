'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Building2,
  CalendarCheck,
  LayoutDashboard,
  ListFilter,
  Phone,
  RefreshCw,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { cn } from '@/lib/utils';
import { fetchSeBookingsInProgress } from '../api/sales-executive-dashboard.api';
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

function formatInrCompact(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '₹0';
  if (value >= 10_000_000) return `₹${(value / 10_000_000).toFixed(2)} Cr`;
  if (value >= 100_000) return `₹${(value / 100_000).toFixed(2)} L`;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function SalesExecutiveBookingsPage() {
  const [refreshing, setRefreshing] = React.useState(false);

  const bookingsQuery = useQuery({
    queryKey: ['se-dash', 'bookings-progress'],
    queryFn: () => fetchSeBookingsInProgress(false),
    staleTime: 60 * 1000,
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchSeBookingsInProgress(true);
      await bookingsQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const bookings = bookingsQuery.data?.bookings ?? [];

  return (
    <CrmShell
      workspaceTag="Sales"
      roleLabel="Sales Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="bookings"
      headerTitle="Bookings"
      headerBadge={
        <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
          {bookings.length} in progress
        </span>
      }
      headerActions={
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-9 bg-card text-xs font-semibold">
            <Link href="/crm/sales-executive/leads?booking_status=pending">Filter in My Leads</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleRefresh()}
            disabled={refreshing || bookingsQuery.isFetching}
            className="h-9 gap-1.5 bg-card text-xs font-semibold"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', (refreshing || bookingsQuery.isFetching) && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      }
    >
      {() => (
        <Card className="border-border bg-card shadow-card">
          <CardContent className="p-5">
            {bookingsQuery.isLoading ? (
              <div className="flex min-h-[200px] items-center justify-center">
                <LoadingState label="Loading bookings..." />
              </div>
            ) : bookingsQuery.isError ? (
              <ErrorState
                title="Unable to load bookings"
                description="Could not fetch your bookings in progress. Please try again."
                onRetry={() => void bookingsQuery.refetch()}
              />
            ) : bookings.length === 0 ? (
              <EmptyState
                title="No bookings in progress"
                description="Bookings you create from My Leads will appear here while pending builder confirmation or CRM verification."
              />
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border">
                {bookings.map((b) => (
                  <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-mono text-sm font-bold text-gold-bronze">{b.booking_code}</p>
                      <p className="font-medium text-foreground">
                        {b.customer.name} · {b.project.name} ({b.unit.unit_number}
                        {b.unit.unit_type ? ` · ${b.unit.unit_type}` : ''})
                      </p>
                      <p className="text-muted-foreground">
                        {b.status_display} · Booking date: {b.booking_date}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-bold text-foreground">
                        {formatInrCompact(b.total_value)}
                      </p>
                      {b.agreement_value !== null ? (
                        <p className="text-[11px] text-muted-foreground">
                          Agreement: {formatInrCompact(b.agreement_value)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </CrmShell>
  );
}
