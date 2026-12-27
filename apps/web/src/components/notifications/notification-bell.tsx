'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export interface WebNotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  reference_type: string | null;
  reference_id: number | null;
  link: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export function NotificationBell(): React.JSX.Element {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<WebNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const stoppedRef = React.useRef(false);

  const fetchUnreadCount = React.useCallback(async () => {
    if (stoppedRef.current) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    try {
      const res = await apiClient.get<ApiSuccessResponse<{ unread_count: number }>>(
        '/notifications/unread-count',
      );
      setUnreadCount(res.data.unread_count ?? 0);
    } catch (err: unknown) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      if (status === 401 || status === 403 || status === 429) {
        stoppedRef.current = true;
      }
    }
  }, []);

  const fetchList = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<
        ApiSuccessResponse<{ notifications: WebNotificationItem[]; unread_count: number }>
      >('/notifications?limit=10');
      setItems(res.data.notifications ?? []);
      setUnreadCount(res.data.unread_count ?? 0);
    } catch {
      // Ignore transient errors in header bell
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchUnreadCount();
    const timer = setInterval(() => {
      void fetchUnreadCount();
    }, 120_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchUnreadCount();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchUnreadCount]);

  React.useEffect(() => {
    if (open) {
      void fetchList();
    }
  }, [open, fetchList]);

  const handleClickItem = async (item: WebNotificationItem) => {
    if (!item.is_read) {
      setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, is_read: true } : x)));
      setUnreadCount((c) => Math.max(0, c - 1));
      try {
        await apiClient.patch(`/notifications/${item.id}/read`);
      } catch {
        // Non-blocking
      }
    }
    setOpen(false);
    if (item.link) {
      router.push(item.link);
    }
  };

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
    setUnreadCount(0);
    try {
      await apiClient.post('/notifications/read-all');
    } catch {
      // Non-blocking
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Notifications"
          className="relative overflow-visible"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 ? (
            <span className="pointer-events-none absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-white ring-2 ring-background">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0 text-xs font-semibold">
            Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
          </DropdownMenuLabel>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
            >
              <CheckCheck className="h-3 w-3" />
              Mark all read
            </button>
          ) : null}
        </div>
        <DropdownMenuSeparator />

        <div className="max-h-80 overflow-y-auto">
          {loading && items.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              Loading notifications...
            </div>
          ) : items.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-muted-foreground">
              You&apos;re all caught up — no notifications yet.
            </div>
          ) : (
            items.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => void handleClickItem(n)}
                className={cn(
                  'flex w-full items-start gap-2.5 border-b border-border px-3 py-2.5 text-left text-xs last:border-0 hover:bg-muted/60',
                  !n.is_read && 'bg-primary/5',
                )}
              >
                <span
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    n.is_read ? 'bg-transparent' : 'bg-primary',
                  )}
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className={cn('truncate text-foreground', !n.is_read ? 'font-semibold' : 'font-medium')}>
                    {n.title}
                  </p>
                  {n.message ? (
                    <p className="line-clamp-2 text-[11px] text-muted-foreground">{n.message}</p>
                  ) : null}
                  <p className="text-[10px] text-muted-foreground/80">
                    {new Date(n.created_at).toLocaleString('en-IN')}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
