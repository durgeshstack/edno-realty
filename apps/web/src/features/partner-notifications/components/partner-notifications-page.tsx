'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CheckCheck, Search } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  partnerNotificationsApi,
  type PartnerNotificationFiltersResponse,
  type PartnerNotificationItem,
} from '../api/partner-notifications-api';

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs > 1 ? 's' : ''} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

export function PartnerNotificationsPage(): React.JSX.Element {
  const router = useRouter();
  const [items, setItems] = React.useState<PartnerNotificationItem[]>([]);
  const [filtersData, setFiltersData] = React.useState<PartnerNotificationFiltersResponse | null>(null);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [page, setPage] = React.useState(1);

  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState('all');
  const [readStatus, setReadStatus] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const loadNotifications = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [listRes, fltRes] = await Promise.all([
        partnerNotificationsApi.list({
          search: search.trim() || undefined,
          category: category !== 'all' ? category : undefined,
          read_status: readStatus !== 'all' ? readStatus : undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          page,
          limit: 20,
        }),
        partnerNotificationsApi.getFilters(),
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
  }, [search, category, readStatus, dateFrom, dateTo, page]);

  React.useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const categoryOptions = React.useMemo<DropdownOption[]>(() => [
    { value: 'all', label: 'All Categories' },
    ...(filtersData?.categories.map((c) => ({ value: c.value, label: c.label })) ?? []),
  ], [filtersData]);

  const readStatusOptions: DropdownOption[] = [
    { value: 'all', label: 'All' },
    { value: 'unread', label: 'Unread' },
    { value: 'read', label: 'Read' },
  ];

  const handleMarkAllRead = async () => {
    try {
      const res = await partnerNotificationsApi.markAllRead();
      setToastMsg(res.message);
      setTimeout(() => setToastMsg(null), 4000);
      await loadNotifications();
    } catch {
      setErrorMsg('Failed to mark all notifications as read.');
    }
  };

  const handleToggleRead = async (item: PartnerNotificationItem) => {
    try {
      if (item.is_read) {
        await partnerNotificationsApi.markUnread(item.id);
      } else {
        await partnerNotificationsApi.markRead(item.id);
      }
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: !item.is_read } : n)),
      );
    } catch {
      // ignore
    }
  };

  const handleOpenNotification = async (item: PartnerNotificationItem) => {
    if (!item.is_read) {
      try {
        await partnerNotificationsApi.markRead(item.id);
      } catch {
        // continue navigation
      }
    }
    router.push(item.link);
  };

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="Notifications"
          description="Account activity, lead updates, booking confirmations, commissions, and payouts."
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
        <Card className="flex items-center justify-between border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <span>{errorMsg}</span>
          <Button variant="outline" size="sm" onClick={() => void loadNotifications()}>
            Retry
          </Button>
        </Card>
      ) : null}

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
          <div className="space-y-1.5 md:col-span-2">
            <Label>Search</Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title or message..."
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <StaticDropdown
              options={categoryOptions}
              value={category}
              onChange={(val) => {
                setCategory(String(val || 'all'));
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Read Status</Label>
            <StaticDropdown
              options={readStatusOptions}
              value={readStatus}
              onChange={(val) => {
                setReadStatus(String(val || 'all'));
                setPage(1);
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label>From</Label>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>To</Label>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No notifications yet. You&apos;ll see updates about leads, bookings, commission, and payouts here.
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card
              key={item.id}
              className={cn(
                'flex flex-col justify-between gap-3 p-4 transition-colors sm:flex-row sm:items-center',
                !item.is_read && 'border-primary/30 bg-primary/5',
              )}
            >
              <div
                className="flex-1 cursor-pointer space-y-1"
                onClick={() => void handleOpenNotification(item)}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'inline-block h-2.5 w-2.5 rounded-full',
                      item.is_read ? 'bg-muted-foreground/30' : 'bg-blue-600',
                    )}
                  />
                  <span className="font-semibold text-foreground">{item.title}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    {item.type_display}
                  </span>
                </div>
                {item.message ? (
                  <p className="pl-4 text-xs text-muted-foreground">{item.message}</p>
                ) : null}
                <p className="pl-4 text-[11px] text-muted-foreground">
                  {formatRelativeTime(item.created_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleToggleRead(item)}
                >
                  {item.is_read ? 'Mark Unread' : 'Mark Read'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleOpenNotification(item)}
                >
                  View
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Page {page} of {totalPages} ({total} notifications)
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}
