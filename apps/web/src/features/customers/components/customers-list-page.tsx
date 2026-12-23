'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import {
  CUSTOMER_ATTRIBUTION_TYPES,
  CUSTOMER_SOURCES,
  type CustomerListResponse,
  type CustomerStatsResponse,
  type DropdownOption,
} from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  formatCurrencyInr,
  formatDateOnly,
  LeadSourceBadge,
} from '@/features/leads/components/lead-badges';
import { encodeRouteId } from '@/lib/url-id';
import { customersApi } from '../api/customers-api';

const SOURCE_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Sources' },
  ...CUSTOMER_SOURCES.map((s) => ({
    value: s,
    label: s.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
  })),
];

const ATTRIBUTION_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Attributions' },
  ...CUSTOMER_ATTRIBUTION_TYPES.map((a) => ({
    value: a,
    label: a.replace(/\b\w/g, (c) => c.toUpperCase()),
  })),
];

const CONSENT_OPTIONS: DropdownOption<'all' | 'true' | 'false'>[] = [
  { value: 'all', label: 'Consent: All' },
  { value: 'true', label: 'Consent Given' },
  { value: 'false', label: 'Consent Pending' },
];

export function CustomersListPage() {
  const [search, setSearch] = React.useState('');
  const [source, setSource] = React.useState('all');
  const [partnerId, setPartnerId] = React.useState('');
  const [attributionType, setAttributionType] = React.useState('all');
  const [consentGiven, setConsentGiven] = React.useState<'all' | 'true' | 'false'>('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);

  const [data, setData] = React.useState<CustomerListResponse | null>(null);
  const [stats, setStats] = React.useState<CustomerStatsResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const buildQueryParams = React.useCallback(
    () => ({
      search: search.trim() || undefined,
      source,
      partner_id: partnerId ? Number(partnerId) : undefined,
      attribution_type: attributionType,
      consent_given: consentGiven,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      page,
      limit: 20,
    }),
    [search, source, partnerId, attributionType, consentGiven, dateFrom, dateTo, page],
  );

  const loadCustomers = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [listRes, statsRes] = await Promise.all([
        customersApi.list(buildQueryParams()),
        customersApi.stats(),
      ]);
      setData(listRes);
      setStats(statsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customers');
    } finally {
      setIsLoading(false);
    }
  }, [buildQueryParams]);

  React.useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const clearFilters = () => {
    setSearch('');
    setSource('all');
    setPartnerId('');
    setAttributionType('all');
    setConsentGiven('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    source !== 'all' ||
    Boolean(partnerId) ||
    attributionType !== 'all' ||
    consentGiven !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const partnerOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'All Partners' },
      ...(data?.options.partners.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
    ],
    [data],
  );

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await customersApi.exportExcel(buildQueryParams());
      showToast('Customers exported to Excel');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title={`Customers${data?.city ? ` · ${data.city.name}` : ''}`}
        description="View customer lifecycle, partner attribution, and contact history in your city."
        actions={
          <Button variant="outline" onClick={handleExport} disabled={isExporting}>
            <Download className="mr-1.5 h-4 w-4" />
            {isExporting ? 'Exporting...' : 'Export Excel'}
          </Button>
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {stats && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">Total Customers</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">
                {stats.total_customers.toLocaleString('en-IN')}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">New This Month</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                {stats.this_month.new_customers.toLocaleString('en-IN')}
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">With Bookings</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">
                {stats.this_month.customers_with_booking.toLocaleString('en-IN')} (
                {stats.this_month.conversion_percent}%)
              </div>
            </CardContent>
          </Card>
          <Card className="rounded-2xl border-border shadow-card">
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">Consent Given</div>
              <div className="mt-1 text-2xl font-semibold text-foreground">
                {stats.consent_given.toLocaleString('en-IN')}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card className="mb-5 rounded-2xl border-border shadow-card">
        <CardContent className="space-y-3 p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search code, name, mobile, email..."
                className="pl-9"
              />
            </div>
            <StaticDropdown
              options={SOURCE_OPTIONS}
              value={source}
              onChange={(v) => {
                setSource(typeof v === 'string' ? v : 'all');
                setPage(1);
              }}
              placeholder="Source"
            />
            <StaticDropdown
              options={partnerOptions}
              value={partnerId}
              onChange={(v) => {
                setPartnerId(typeof v === 'string' ? v : '');
                setPage(1);
              }}
              placeholder="Partner"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StaticDropdown
                options={ATTRIBUTION_OPTIONS}
                value={attributionType}
                onChange={(v) => {
                  setAttributionType(typeof v === 'string' ? v : 'all');
                  setPage(1);
                }}
                placeholder="Attribution"
              />
              <StaticDropdown
                options={CONSENT_OPTIONS}
                value={consentGiven}
                onChange={(v) => {
                  setConsentGiven(v === 'true' || v === 'false' || v === 'all' ? v : 'all');
                  setPage(1);
                }}
                placeholder="Consent"
              />
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                aria-label="Date from"
              />
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                aria-label="Date to"
              />
            </div>

            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear Filters
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => void loadCustomers()}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Refresh
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {error ? (
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <AlertTriangle className="h-8 w-8 text-destructive" />
            <div className="text-sm font-medium text-foreground">{error}</div>
            <Button variant="outline" size="sm" onClick={() => void loadCustomers()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : isLoading ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="space-y-3 p-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-12 animate-pulse rounded-xl bg-muted/60" />
            ))}
          </CardContent>
        </Card>
      ) : !data || data.data.length === 0 ? (
        <Card className="rounded-2xl border-border">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <Users className="h-8 w-8 text-muted-foreground" />
            <div className="text-sm font-medium text-foreground">
              {hasActiveFilters
                ? 'No customers found matching filters'
                : 'No customers in your city yet'}
            </div>
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden rounded-2xl border-border shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Mobile (Masked)</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Leads</th>
                  <th className="px-4 py-3 font-medium">Bookings</th>
                  <th className="px-4 py-3 font-medium">Value</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((cust) => {
                  const detailHref = `/city-admin/customers/${encodeRouteId(cust.id)}`;
                  return (
                    <tr key={cust.id} className="transition hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">
                        <Link href={detailHref} className="text-primary hover:underline">
                          {cust.customer_code}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{cust.full_name}</div>
                        <div className="text-xs text-muted-foreground">{cust.email ?? '—'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-foreground">{cust.mobile}</td>
                      <td className="px-4 py-3">
                        <LeadSourceBadge source={cust.source} />
                        {cust.source_partner && (
                          <div className="mt-1 text-xs text-muted-foreground">
                            {cust.source_partner.name}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-foreground">{cust.leads_count}</td>
                      <td className="px-4 py-3 text-foreground">{cust.bookings_count}</td>
                      <td className="px-4 py-3 text-foreground">
                        {formatCurrencyInr(cust.total_value)}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatDateOnly(cust.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={detailHref}>
                            <Eye className="mr-1.5 h-4 w-4" />
                            View
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <div>
              Showing {(data.pagination.current_page - 1) * data.pagination.per_page + 1}–
              {Math.min(
                data.pagination.current_page * data.pagination.per_page,
                data.pagination.total,
              )}{' '}
              of {data.pagination.total.toLocaleString('en-IN')} customers
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span>
                Page {data.pagination.current_page} of {data.pagination.total_pages}
              </span>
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
