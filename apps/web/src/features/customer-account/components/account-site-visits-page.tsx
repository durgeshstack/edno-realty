'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/common/pagination';
import { SearchInput } from '@/components/common/search-input';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { fetchCustomerSiteVisits } from '../api/customer-account.api';
import { AccountShell } from './account-shell';
import { CustomerStatusBadge } from './status-badge';

const VISIT_STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'scheduled', label: 'Confirmed' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'no_show', label: 'Missed Visit' },
];

export function AccountSiteVisitsPage() {
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [page, setPage] = React.useState(1);

  const query = useQuery({
    queryKey: ['customer-account', 'site-visits', search, status, page],
    queryFn: () =>
      fetchCustomerSiteVisits({
        search: search.trim() || undefined,
        status: status !== 'all' ? status : undefined,
        page,
        limit: 20,
      }),
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination;
  const hasFilters = Boolean(search.trim()) || status !== 'all';

  return (
    <AccountShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">My Site Visits</h1>
          <p className="text-sm text-muted-foreground">
            Track requested, confirmed, and completed property visits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-72">
            <SearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search visit ID, lead, or project..."
            />
          </div>
          <div className="w-44">
            <StaticDropdown
              options={VISIT_STATUS_OPTIONS}
              value={status}
              onChange={(val) => {
                setStatus(!val || Array.isArray(val) ? 'all' : String(val));
                setPage(1);
              }}
              searchable={false}
              clearable={false}
              className="bg-card"
            />
          </div>
          {hasFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('');
                setStatus('all');
                setPage(1);
              }}
            >
              Clear Filters
            </Button>
          ) : null}
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading your site visits..." />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No site visits match your filters' : 'No site visits yet'}
            description={
              hasFilters
                ? 'Try clearing filters.'
                : 'Request a site visit from any project detail page.'
            }
            action={
              !hasFilters ? (
                <Button asChild size="sm">
                  <Link href="/">Browse Projects</Link>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Card className="divide-y divide-border overflow-hidden rounded-2xl shadow-card">
            {items.map((sv) => (
              <Link
                key={sv.id}
                href={`/account/site-visits/${sv.id}`}
                className="flex flex-col justify-between gap-3 p-5 transition-colors hover:bg-portal-surface-low/70 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-foreground">{sv.project.name}</h2>
                    <CustomerStatusBadge label={sv.status_display} tone={sv.status_tone} />
                  </div>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {sv.scheduled_date}
                    {sv.scheduled_time ? ` · ${sv.scheduled_time}` : ''} ·{' '}
                    <span className="font-mono font-semibold text-foreground">
                      {sv.site_visit_code}
                    </span>{' '}
                    · <span className="font-mono">{sv.lead.lead_code}</span>
                  </p>
                </div>
                <span className="shrink-0 text-xs font-bold text-gold-bronze">View Details →</span>
              </Link>
            ))}
          </Card>
        )}

        {pagination && pagination.total_pages > 1 ? (
          <Pagination
            page={pagination.current_page}
            totalPages={pagination.total_pages}
            total={pagination.total}
            onPageChange={setPage}
          />
        ) : null}
      </div>
    </AccountShell>
  );
}
