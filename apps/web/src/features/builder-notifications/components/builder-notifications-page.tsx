'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, Clock, Search } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { normalizeBuilderLink } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import {
  builderNotificationsApi,
  type BuilderNotificationFiltersResponse,
  type BuilderNotificationItem,
  type BuilderNotificationPriority,
} from '../api/builder-notifications-api';

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getActionLabel(item: BuilderNotificationItem): string {
  if (item.type === 'booking_confirmation_needed') return 'Confirm Now →';
  if (item.reference_type === 'booking') return 'View Booking →';
  if (item.reference_type === 'project') return 'View Project →';
  if (item.reference_type === 'unit') return 'View Unit →';
  if (item.reference_type === 'builder_commission' || item.reference_type === 'commission') {
    return 'View Commission →';
  }
  return 'View →';
}

function getPriorityStyles(priority: BuilderNotificationPriority): {
  bar: string;
  badge: string;
  label: string;
} {
  switch (priority) {
    case 'urgent':
      return {
        bar: 'border-l-4 border-l-destructive bg-destructive/5',
        badge: 'bg-destructive/15 text-destructive',
        label: 'Urgent',
      };
    case 'high':
      return {
        bar: 'border-l-4 border-l-red-500',
        badge: 'bg-red-500/10 text-red-600 dark:text-red-400',
        label: 'High',
      };
    case 'medium':
      return {
        bar: 'border-l-4 border-l-amber-500',
        badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
        label: 'Medium',
      };
    case 'normal':
    default:
      return {
        bar: 'border-l-4 border-l-transparent',
        badge: 'bg-muted text-muted-foreground',
        label: 'Normal',
      };
  }
}

export function BuilderNotificationsPage(): React.JSX.Element {
  const router = useRouter();
  const [items, setItems] = React.useState<BuilderNotificationItem[]>([]);
  const [filtersData, setFiltersData] = React.useState<BuilderNotificationFiltersResponse | null>(
    null,
  );
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [page, setPage] = React.useState(1);

  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('all');
  const [priority, setPriority] = React.useState('all');
  const [type, setType] = React.useState('all');
  const [readStatus, setReadStatus] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');

  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const hasNonReadFilters =
    search.trim() !== '' ||
    category !== 'all' ||
    priority !== 'all' ||
    type !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '';

  const hasActiveFilters = hasNonReadFilters || readStatus !== 'all';

  const loadNotifications = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [listRes, fltRes] = await Promise.all([
        builderNotificationsApi.list({
          search: search.trim() || undefined,
          type: type !== 'all' ? type : undefined,
          category: category !== 'all' ? category : undefined,
          priority: priority !== 'all' ? priority : undefined,
          read_status: readStatus !== 'all' ? readStatus : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page,
          limit: 20,
        }),
        builderNotificationsApi.getFilters(),
      ]);
      setItems(listRes.data);
      setTotal(listRes.pagination.total);
      setTotalPages(listRes.pagination.total_pages);
      setFiltersData(fltRes);
    } catch {
      setErrorMsg('Unable to load notifications. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [search, type, category, priority, readStatus, dateFrom, dateTo, page]);

  React.useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const categoryOptions = React.useMemo<DropdownOption[]>(
    () => [
      { value: 'all', label: 'All Categories' },
      ...(filtersData?.categories.map((c) => ({ value: c.value, label: c.label })) ?? []),
    ],
    [filtersData],
  );

  const priorityOptions = React.useMemo<DropdownOption[]>(
    () => [
      { value: 'all', label: 'All Priorities' },
      ...(filtersData?.priorities.map((p) => ({ value: p.value, label: p.label })) ?? []),
    ],
    [filtersData],
  );

  const typeOptions = React.useMemo<DropdownOption[]>(
    () => [
      { value: 'all', label: 'All Types' },
      ...(filtersData?.types.map((t) => ({ value: t.value, label: t.label })) ?? []),
    ],
    [filtersData],
  );

  const readStatusOptions: DropdownOption[] = [
    { value: 'all', label: 'All' },
    { value: 'unread', label: 'Unread' },
    { value: 'read', label: 'Read' },
  ];

  const handleClearFilters = () => {
    setSearch('');
    setCategory('all');
    setPriority('all');
    setType('all');
    setReadStatus('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await builderNotificationsApi.markAllRead();
      setToastMsg(res.message);
      showFeedbackFromNotice(res.message);
      setTimeout(() => setToastMsg(null), 4000);
      await loadNotifications();
    } catch {
      setErrorMsg('Failed to mark all notifications as read.');
    }
  };

  const handleToggleRead = async (item: BuilderNotificationItem) => {
    try {
      if (item.is_read) {
        await builderNotificationsApi.markUnread(item.id);
      } else {
        await builderNotificationsApi.markRead(item.id);
      }
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: !item.is_read } : n)),
      );
    } catch {
      setErrorMsg('Failed to update notification status.');
    }
  };

  const handleOpenNotification = async (item: BuilderNotificationItem) => {
    if (!item.is_read) {
      try {
        await builderNotificationsApi.markRead(item.id);
      } catch {
        // continue navigation
      }
    }
    router.push(normalizeBuilderLink(item.link));
  };

  const startIdx = total === 0 ? 0 : (page - 1) * 20 + 1;
  const endIdx = Math.min(page * 20, total);

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="Notifications"
          description="Booking confirmation alerts, project approvals, inventory verifications, and commission updates."
        />
        <Button variant="outline" size="sm" onClick={() => void handleMarkAllRead()}>
          <CheckCheck className="mr-1.5 h-4 w-4" /> Mark All Read
        </Button>
      </div>

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      {errorMsg ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <span>{errorMsg}</span>
          <Button variant="outline" size="sm" onClick={() => void loadNotifications()}>
            Retry
          </Button>
        </Card>
      ) : null}

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="space-y-1 lg:col-span-2">
          <Label className="text-xs">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title or message..."
              className="pl-8"
            />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Category</Label>
          <StaticDropdown<string>
            options={categoryOptions}
            value={category}
            onChange={(v) => {
              setCategory(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Priority</Label>
          <StaticDropdown<string>
            options={priorityOptions}
            value={priority}
            onChange={(v) => {
              setPriority(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Type</Label>
          <StaticDropdown<string>
            options={typeOptions}
            value={type}
            onChange={(v) => {
              setType(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Read Status</Label>
          <StaticDropdown<string>
            options={readStatusOptions}
            value={readStatus}
            onChange={(v) => {
              setReadStatus(typeof v === 'string' ? v : 'all');
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1 sm:col-span-2 lg:col-span-3">
          <Label className="text-xs">Date Range</Label>
          <DateRangePicker
            id="bn-date-range"
            from={dateFrom}
            to={dateTo}
            onChange={(range) => {
              setDateFrom(range.from);
              setDateTo(range.to);
              setPage(1);
            }}
          />
        </div>
        {hasActiveFilters ? (
          <div className="flex items-end">
            <Button variant="ghost" size="sm" onClick={handleClearFilters}>
              Clear Filters
            </Button>
          </div>
        ) : null}
      </Card>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((k) => (
            <div key={k} className="h-20 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="space-y-2 p-10 text-center">
          <Bell className="mx-auto h-8 w-8 text-muted-foreground/60" />
          {!hasNonReadFilters && readStatus === 'unread' ? (
            <>
              <p className="text-sm font-medium text-foreground">All caught up!</p>
              <p className="text-xs text-muted-foreground">You have no unread notifications.</p>
            </>
          ) : hasActiveFilters ? (
            <>
              <p className="text-sm font-medium text-foreground">No notifications match filters</p>
              <Button variant="outline" size="sm" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-foreground">No notifications yet</p>
              <p className="text-xs text-muted-foreground">
                You&apos;ll see updates about bookings, projects, inventory and commission here.
              </p>
            </>
          )}
        </Card>
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {items.map((item) => {
            const pStyle = getPriorityStyles(item.priority);
            const isUrgent = item.priority === 'urgent';
            return (
              <div
                key={item.id}
                className={cn(
                  'flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-start sm:justify-between',
                  pStyle.bar,
                  !item.is_read && !isUrgent && 'bg-primary/5',
                )}
              >
                <button
                  type="button"
                  onClick={() => void handleOpenNotification(item)}
                  className="flex-1 space-y-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'inline-block h-2 w-2 shrink-0 rounded-full',
                        isUrgent
                          ? 'bg-destructive'
                          : item.is_read
                            ? 'bg-muted-foreground/30'
                            : 'bg-blue-600',
                      )}
                    />
                    <span
                      className={cn(
                        'text-sm text-foreground',
                        isUrgent || !item.is_read ? 'font-semibold' : 'font-medium',
                      )}
                    >
                      {item.title}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                        pStyle.badge,
                      )}
                    >
                      {pStyle.label}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatRelativeTime(item.created_at)}
                    </span>
                  </div>
                  {item.message ? (
                    <p className="pl-4 text-xs text-muted-foreground">{item.message}</p>
                  ) : null}
                  {item.countdown ? (
                    <p className="flex items-center gap-1 pl-4 text-xs font-medium text-destructive">
                      <Clock className="h-3.5 w-3.5" />
                      Confirm within{' '}
                      {item.countdown.days_remaining > 0
                        ? `${item.countdown.days_remaining} day${item.countdown.days_remaining > 1 ? 's' : ''}, ${item.countdown.hours_remaining} hour${item.countdown.hours_remaining !== 1 ? 's' : ''}`
                        : `${item.countdown.hours_remaining} hour${item.countdown.hours_remaining !== 1 ? 's' : ''}`}
                    </p>
                  ) : null}
                  <p className="pl-4 text-xs font-medium text-primary hover:underline">
                    {getActionLabel(item)}
                  </p>
                </button>
                <div className="flex shrink-0 items-center gap-2 pl-4 sm:pl-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleToggleRead(item)}
                  >
                    {item.is_read ? 'Mark Unread' : 'Mark Read'}
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {totalPages > 1 || total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            Showing {startIdx}–{endIdx} of {total}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="px-1">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </PageContainer>
  );
}
