'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface CustomerRow {
  id: number;
  customer_code: string;
  name: string;
  email: string | null;
  mobile: string;
  city: { id: number; name: string } | null;
  source: string;
  source_partner: { id: number; name: string } | null;
  lead_count: number;
  status: string;
  created_at: string | null;
}

interface CustomersResponse {
  data: CustomerRow[];
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { dateStyle: 'medium' });
}

export default function SuperAdminCustomersPage() {
  const [searchInput, setSearchInput] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [cityId, setCityId] = React.useState('all');
  const [source, setSource] = React.useState('all');
  const [page, setPage] = React.useState(1);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const filtersQuery = useQuery({
    queryKey: ['sa-customers', 'filters'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<{ cities: Array<{ id: number; name: string }> }>>(
          '/super-admin/customers/filters',
        )
      ).data,
  });

  const listQuery = useQuery({
    queryKey: ['sa-customers', 'list', search, cityId, source, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<CustomersResponse>>('/super-admin/customers', {
          params: {
            search: search || undefined,
            city_id: cityId !== 'all' ? Number(cityId) : undefined,
            source,
            page,
            limit: 20,
          },
        })
      ).data,
  });

  const rows = listQuery.data?.data ?? [];
  const pg = listQuery.data?.pagination;

  return (
    <PageContainer className="w-full min-w-0 max-w-full space-y-5">
      <PageHeader
        title="Customers"
        description="Platform-wide customer directory across all cities and lead sources."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void listQuery.refetch()}
            className="h-9 gap-1.5 text-xs"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', listQuery.isFetching && 'animate-spin')} />
            Refresh
          </Button>
        }
      />

      <Card className="border-border bg-card shadow-card">
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email, mobile, code..."
              className="h-9 bg-background pl-9 text-xs"
            />
          </div>

          <div className="w-44">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Cities' },
                ...(filtersQuery.data?.cities ?? []).map((c) => ({
                  value: String(c.id),
                  label: c.name,
                })),
              ]}
              value={cityId}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setCityId(v);
                  setPage(1);
                }
              }}
              placeholder="All Cities"
              searchable
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>

          <div className="w-44">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Sources' },
                { value: 'customer_portal', label: 'Customer Portal' },
                { value: 'partner', label: 'Partner Referral' },
                { value: 'website', label: 'Website' },
                { value: 'direct', label: 'Direct' },
              ]}
              value={source}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setSource(v);
                  setPage(1);
                }
              }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-xs"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden border-border bg-card shadow-card">
        <CardContent className="p-0">
          {listQuery.isLoading ? (
            <div className="p-6">
              <LoadingState label="Loading customers..." />
            </div>
          ) : listQuery.isError ? (
            <div className="p-6">
              <ErrorState onRetry={() => void listQuery.refetch()} />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No customers found" description="Try adjusting the search or filters." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-[11px] font-bold uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">City</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Leads</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-mono text-[11px] font-semibold">
                        {row.customer_code || `#${row.id}`}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-foreground">{row.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {row.mobile}
                          {row.email ? ` · ${row.email}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3">{row.city?.name ?? '—'}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium capitalize">
                          {row.source.replace(/_/g, ' ')}
                        </span>
                        {row.source_partner ? (
                          <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {row.source_partner.name}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-semibold">{row.lead_count}</td>
                      <td className="px-4 py-3 text-muted-foreground">{fmtDate(row.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pg && pg.total > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page <strong className="text-foreground">{pg.current_page}</strong> of{' '}
                <strong className="text-foreground">{pg.total_pages}</strong> ({pg.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 gap-1 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= pg.total_pages}
                  onClick={() => setPage((p) => Math.min(pg.total_pages, p + 1))}
                  className="h-8 gap-1 text-xs"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
