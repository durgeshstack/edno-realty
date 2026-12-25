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
import { fetchCustomerEnquiries } from '../api/customer-account.api';
import { AccountShell } from './account-shell';
import { CustomerStatusBadge } from './status-badge';

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'new', label: 'Submitted' },
  { value: 'assigned', label: 'Under Review' },
  { value: 'first_call_completed', label: 'Team Contacted You' },
  { value: 'interested', label: 'Interested' },
  { value: 'site_visit_scheduled', label: 'Site Visit Scheduled' },
  { value: 'site_visit_completed', label: 'Site Visit Done' },
  { value: 'booking_verified', label: 'Booking Confirmed' },
  { value: 'lost', label: 'Closed' },
];

export function AccountEnquiriesPage() {
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [page, setPage] = React.useState(1);

  const query = useQuery({
    queryKey: ['customer-account', 'enquiries', search, status, page],
    queryFn: () =>
      fetchCustomerEnquiries({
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground">My Enquiries</h1>
          <p className="text-sm text-muted-foreground">
            Read-only history of your property enquiries submitted through EDNO Realty.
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
              placeholder="Search by code or project..."
            />
          </div>
          <div className="w-48">
            <StaticDropdown
              options={STATUS_FILTER_OPTIONS}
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
          <LoadingState label="Loading your enquiries..." />
        ) : query.isError ? (
          <ErrorState onRetry={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            title={hasFilters ? 'No enquiries match your filters' : 'No enquiries yet'}
            description={
              hasFilters
                ? 'Try clearing filters to view all enquiries.'
                : 'Browse verified projects to get started!'
            }
            action={
              hasFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setStatus('all');
                  }}
                >
                  Clear Filters
                </Button>
              ) : (
                <Button asChild size="sm">
                  <Link href="/">Browse Projects</Link>
                </Button>
              )
            }
          />
        ) : (
          <Card className="divide-y divide-border overflow-hidden rounded-2xl shadow-card">
            {items.map((item) => (
              <Link
                key={item.id}
                href={`/account/enquiries/${item.id}`}
                className="flex flex-col justify-between gap-3 p-5 transition-colors hover:bg-portal-surface-low/70 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-foreground">{item.project.name}</h2>
                    <CustomerStatusBadge label={item.status_display} tone={item.status_tone} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-mono font-semibold text-foreground">{item.lead_code}</span>
                    {' · '}
                    {new Date(item.created_at).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                    {item.project.location ? ` · ${item.project.location}` : ''}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.site_visits_count} site {item.site_visits_count === 1 ? 'visit' : 'visits'}
                    {item.booking_code ? ` · Booking: ${item.booking_code}` : ''}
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
