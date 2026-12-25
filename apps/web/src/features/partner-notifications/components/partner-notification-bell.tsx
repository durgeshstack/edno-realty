'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { normalizePartnerLink } from '@/lib/url-id';
import { cn } from '@/lib/utils';
import {
  partnerNotificationsApi,
  type PartnerNotificationItem,
} from '../api/partner-notifications-api';

export function PartnerNotificationBell(): React.JSX.Element {
  const pathname = usePathname();
  const router = useRouter();
  const [recent, setRecent] = React.useState<PartnerNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [open, setOpen] = React.useState(false);

  const loadUnread = React.useCallback(async () => {
    try {
      const res = await partnerNotificationsApi.getUnreadCount();
      setUnreadCount(res.unread_count);
    } catch {
      // ignore
    }
  }, []);

  const loadRecent = React.useCallback(async () => {
    try {
      const res = await partnerNotificationsApi.getRecent();
      setRecent(res.notifications);
      setUnreadCount(res.unread_count);
    } catch {
      // ignore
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

  const handleClickItem = async (item: PartnerNotificationItem) => {
    setOpen(false);
    if (!item.is_read) {
      try {
        const res = await partnerNotificationsApi.markRead(item.id);
        setUnreadCount(res.unread_count);
      } catch {
        // ignore
      }
    }
    router.push(normalizePartnerLink(item.link));
  };

  const handleMarkAllRead = async () => {
    try {
      await partnerNotificationsApi.markAllRead();
      setUnreadCount(0);
      setRecent((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // ignore
    }
  };

  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="Notifications" className="relative">
          <Bell className="h-4 w-4" />
          {unreadCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {badgeText}
            </span>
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
        {recent.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-muted-foreground">
            No notifications yet.
          </div>
        ) : (
          <div className="max-h-72 space-y-1 overflow-y-auto p-1">
            {recent.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void handleClickItem(item)}
                className={cn(
                  'w-full rounded-md px-2.5 py-2 text-left text-xs transition-colors hover:bg-accent',
                  !item.is_read && 'bg-primary/5',
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      'inline-block h-2 w-2 shrink-0 rounded-full',
                      item.is_read ? 'bg-muted-foreground/30' : 'bg-blue-600',
                    )}
                  />
                  <span className="truncate font-medium text-foreground">{item.title}</span>
                </div>
                {item.message ? (
                  <p className="mt-0.5 line-clamp-2 pl-3.5 text-[11px] text-muted-foreground">
                    {item.message}
                  </p>
                ) : null}
              </button>
            ))}
          </div>
        )}
        <DropdownMenuSeparator />
        <div className="p-1.5 text-center">
          <Link
            href="/partner/notifications"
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
