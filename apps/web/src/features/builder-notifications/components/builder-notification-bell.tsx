'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { normalizeBuilderLink } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import {
  builderNotificationsApi,
  type BuilderNotificationItem,
} from '../api/builder-notifications-api';

export function BuilderNotificationBell(): React.JSX.Element {
  const pathname = usePathname();
  const router = useRouter();
  const [recent, setRecent] = React.useState<BuilderNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [urgentUnreadCount, setUrgentUnreadCount] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [open, setOpen] = React.useState(false);

  const loadUnread = React.useCallback(async () => {
    try {
      const res = await builderNotificationsApi.getUnreadCount();
      setUnreadCount(res.unread_count);
      setUrgentUnreadCount(res.urgent_unread_count);
    } catch {
      // ignore
    }
  }, []);

  const loadRecent = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await builderNotificationsApi.getRecent();
      setRecent(res.notifications);
      setUnreadCount(res.unread_count);
      setUrgentUnreadCount(res.urgent_unread_count);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadUnread();
  }, [loadUnread, pathname]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      void loadRecent();
    }
  };

  const handleClickItem = async (item: BuilderNotificationItem) => {
    setOpen(false);
    if (!item.is_read) {
      try {
        const res = await builderNotificationsApi.markRead(item.id);
        setUnreadCount(res.unread_count);
        setUrgentUnreadCount(res.urgent_unread_count);
      } catch {
        // continue navigation
      }
    }
    router.push(normalizeBuilderLink(item.link));
  };

  const handleMarkAllRead = async () => {
    try {
      await builderNotificationsApi.markAllRead();
      setUnreadCount(0);
      setUrgentUnreadCount(0);
      setRecent((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // ignore
    }
  };

  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Notifications"
          className="relative"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 ? (
            <span
              className={cn(
                'absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-primary-foreground',
                urgentUnreadCount > 0 ? 'bg-destructive' : 'bg-primary',
              )}
            >
              {badgeText}
            </span>
          ) : null}
          {urgentUnreadCount > 0 ? (
            <span
              aria-label="Urgent notification"
              className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full bg-destructive ring-2 ring-card"
            />
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0 text-xs font-semibold">Notifications</DropdownMenuLabel>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="text-[11px] font-medium text-primary hover:underline"
            >
              Mark All Read
            </button>
          ) : null}
        </div>
        <DropdownMenuSeparator />
        {loading && recent.length === 0 ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-12 animate-pulse rounded-md bg-muted" />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-muted-foreground">
            No notifications yet
          </div>
        ) : (
          <div className="max-h-72 space-y-1 overflow-y-auto p-1">
            {recent.map((item) => {
              const isUrgent = item.priority === 'urgent';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleClickItem(item)}
                  className={cn(
                    'w-full rounded-md px-2.5 py-2 text-left text-xs transition-colors hover:bg-accent',
                    !item.is_read && 'bg-primary/5',
                    isUrgent && 'border-l-2 border-destructive bg-destructive/5',
                  )}
                >
                  <div className="flex items-center gap-1.5">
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
                        'truncate text-foreground',
                        isUrgent || !item.is_read ? 'font-semibold' : 'font-medium',
                      )}
                    >
                      {item.title}
                    </span>
                  </div>
                  {item.message ? (
                    <p className="mt-0.5 line-clamp-2 pl-3.5 text-[11px] text-muted-foreground">
                      {item.message}
                    </p>
                  ) : null}
                  {item.countdown ? (
                    <p className="mt-1 flex items-center gap-1 pl-3.5 text-[11px] font-medium text-destructive">
                      <Clock className="h-3 w-3" />
                      {item.countdown.days_remaining > 0
                        ? `${item.countdown.days_remaining}d ${item.countdown.hours_remaining}h remaining`
                        : `${item.countdown.hours_remaining}h remaining`}
                    </p>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
        <DropdownMenuSeparator />
        <div className="p-1.5 text-center">
          <Link
            href="/builder/notifications"
            onClick={() => setOpen(false)}
            className="text-xs font-medium text-primary hover:underline"
          >
            View All Notifications →
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
