'use client';

import * as React from 'react';
import Link from 'next/link';
import { Download, Eye, Info, RefreshCw, Search, Users } from 'lucide-react';
import type {
  CityPartnerListResponse,
  CityPartnersStatsResponse,
  DropdownOption,
} from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatCurrencyInr } from '@/features/leads/components/lead-badges';
import { encodeRouteId } from '@/lib/url-id';
import { cityExternalApi } from '../api/city-external-api';

const CATEGORY_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Categories' },
  { value: 'professional', label: 'Professional' },
  { value: 'individual', label: 'Individual' },
];

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'approved', label: 'Approved' },
  { value: 'suspended', label: 'Suspended' },
];

export function CityPartnersListPage() {
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('all');
  const [status, setStatus] = React.useState('all');
  const [page, setPage] = React.useState(1);

  const [data, setData] = React.useState<CityPartnerListResponse | null>(null);
  const [stats, setStats] = React.useState<CityPartnersStatsResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  const load = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [listRes, statsRes] = await Promise.all([
        cityExternalApi.listPartners({
          search: search.trim() || undefined,
          category,
          status,
          page,
          limit: 20,
        }),
        cityExternalApi.partnersStats(),
      ]);
      setData(listRes);
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load partners');
    } finally {
      setIsLoading(false);
    }
  }, [search, category, status, page]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await cityExternalApi.exportPartners({
        search: search.trim() || undefined,
        category,
        status,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title={`Partners${data?.city ? ` · ${data.city.name}` : ''}`}
        description="Read-only view of channel partners actively mapped to your city."
        actions={
          <Button variant="outline" onClick={handleExport} disabled={isExporting}>
            <Download className="mr-1.5 h-4 w-4" />
            {isExporting ? 'Exporting...' : 'Export Excel'}
          </Button>
        }
      />

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-xs text-blue-700 dark:text-blue-300">
        <Info className="h-4 w-4 shrink-0" />
        <span>
          Partner onboarding and approval is handled by Super Admin. You can view partners mapped to{' '}
          {data?.city?.name ?? 'your city'}.
        </span>
      </div>

      {stats && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Total Partners</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">
                {stats.total_partners}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Leads from Partners</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">
                {stats.total_leads_from_partners}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Bookings from Partners</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">
                {stats.total_bookings_from_partners}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Commission Earned</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                {formatCurrencyInr(stats.total_commission_earned)}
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
              placeholder="Search name, code, referral, mobile..."
              className="pl-9"
            />
          </div>
          <div className="w-40">
            <StaticDropdown
              options={CATEGORY_OPTIONS}
              value={category}
              onChange={(v) => {
                setCategory(typeof v === 'string' ? v : 'all');
                setPage(1);
              }}
              placeholder="Category"
            />
          </div>
          <div className="w-40">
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
            <Users className="h-8 w-8 text-muted-foreground" />
            <div className="text-sm font-medium text-foreground">
              No partners mapped to your city yet
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden rounded-2xl border-border shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Mobile</th>
                  <th className="px-4 py-3 font-medium">Leads</th>
                  <th className="px-4 py-3 font-medium">Bookings</th>
                  <th className="px-4 py-3 font-medium">Commission</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((p) => {
                  const href = `/city-admin/partners/${encodeRouteId(p.id)}`;
                  return (
                    <tr key={p.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">
                        <Link href={href} className="text-primary hover:underline">
                          {p.partner_code}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">{p.name}</td>
                      <td className="px-4 py-3 capitalize text-muted-foreground">{p.category}</td>
                      <td className="px-4 py-3 font-mono text-xs text-foreground">{p.mobile}</td>
                      <td className="px-4 py-3 text-foreground">{p.own_city_leads_count}</td>
                      <td className="px-4 py-3 text-foreground">{p.own_city_bookings_count}</td>
                      <td className="px-4 py-3 text-foreground">
                        {formatCurrencyInr(p.own_city_commission_earned)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                            p.status === 'approved'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={href}>
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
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
