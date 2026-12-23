'use client';

import * as React from 'react';
import { Download, Info, RefreshCw, Search, Wallet } from 'lucide-react';
import type {
  CityBuilderCommissionListItem,
  CityBuilderCommissionsStats,
  DropdownOption,
} from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatCurrencyInr } from '@/features/leads/components/lead-badges';
import {
  cityCommissionsApi,
  type CityPaginatedList,
} from '../api/city-commissions-api';

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'partial', label: 'Partial' },
  { value: 'received', label: 'Received' },
  { value: 'reversed', label: 'Reversed' },
];

export function CityBuilderCommissionsPage() {
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [page, setPage] = React.useState(1);

  const [data, setData] =
    React.useState<CityPaginatedList<CityBuilderCommissionListItem> | null>(null);
  const [stats, setStats] = React.useState<CityBuilderCommissionsStats | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [listRes, statsRes] = await Promise.all([
        cityCommissionsApi.listBuilderCommissions({
          search: search.trim() || undefined,
          status,
          page,
          limit: 20,
        }),
        cityCommissionsApi.builderCommissionsStats(),
      ]);
      setData(listRes);
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load builder commissions');
    } finally {
      setIsLoading(false);
    }
  }, [search, status, page]);

  React.useEffect(() => {
    void load();
  }, [load]);

  return (
    <PageContainer>
      <PageHeader
        title={`Builder Commissions${data?.city ? ` · ${data.city.name}` : ''}`}
        description="Read-only view of builder commissions for bookings in your city."
        actions={
          <Button variant="outline" onClick={() => void cityCommissionsApi.exportBuilderCommissions()}>
            <Download className="mr-1.5 h-4 w-4" />
            Export Excel
          </Button>
        }
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-xs text-blue-700 dark:text-blue-300">
        <Info className="h-4 w-4 shrink-0" />
        <span>
          Builder commission entries are managed by Accountant and Commission rules by Super Admin.
          You can view commission data for {data?.city?.name ?? 'your city'} bookings.
        </span>
      </div>

      {stats && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Total Expected</div>
              <div className="mt-1 text-xl font-semibold text-foreground">
                {formatCurrencyInr(stats.total_expected)}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Total Received</div>
              <div className="mt-1 text-xl font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrencyInr(stats.total_received)}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Pending</div>
              <div className="mt-1 text-xl font-semibold text-amber-600 dark:text-amber-400">
                {formatCurrencyInr(stats.total_pending)}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Total Entries</div>
              <div className="mt-1 text-xl font-semibold text-foreground">
                {stats.total_builder_commissions}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="mb-5 rounded-2xl border-border shadow-card">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search booking code, builder, project..."
              className="pl-9"
            />
          </div>
          <div className="w-44">
            <StaticDropdown
              options={STATUS_OPTIONS}
              value={status}
              onChange={(v) => {
                setStatus(typeof v === 'string' ? v : 'all');
                setPage(1);
              }}
              placeholder="Status"
            />
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh
          </Button>
        </CardContent>
      </Card>

      {error ? (
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="py-10 text-center text-sm text-destructive">{error}</CardContent>
        </Card>
      ) : isLoading ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="space-y-3 p-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-muted/60" />
            ))}
          </CardContent>
        </Card>
      ) : !data || data.data.length === 0 ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
            <Wallet className="h-8 w-8 text-muted-foreground" />
            <div className="text-sm font-medium text-foreground">
              No builder commission entries yet
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden rounded-2xl border-border shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Booking</th>
                  <th className="px-4 py-3 font-medium">Builder</th>
                  <th className="px-4 py-3 font-medium">Project</th>
                  <th className="px-4 py-3 font-medium">Expected</th>
                  <th className="px-4 py-3 font-medium">Received</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-medium text-foreground">
                      {row.booking.booking_code}
                    </td>
                    <td className="px-4 py-3 text-foreground">{row.builder.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{row.project.name}</td>
                    <td className="px-4 py-3 text-foreground">
                      {formatCurrencyInr(row.expected_amount)}
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {formatCurrencyInr(row.received_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium capitalize">
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {data.pagination.current_page} of {data.pagination.total_pages} (
              {data.pagination.total} total)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.pagination.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}
    </PageContainer>
  );
}
