'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import type { WebNotificationItem } from '@/components/notifications/notification-bell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiClient } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export default function BuilderNotificationsPage(): React.JSX.Element {
  const router = useRouter();
  const [items, setItems] = React.useState<WebNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<
        ApiSuccessResponse<{ notifications: WebNotificationItem[]; unread_count: number }>
      >(`/notifications?limit=30${unreadOnly ? '&unread_only=true' : ''}`);
      setItems(res.data.notifications ?? []);
      setUnreadCount(res.data.unread_count ?? 0);
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleMarkAllRead = async () => {
    await apiClient.post('/notifications/read-all');
    await load();
  };

  const handleOpen = async (item: WebNotificationItem) => {
    if (!item.is_read) {
      await apiClient.patch(`/notifications/${item.id}/read`);
    }
    if (item.link) {
      router.push(item.link);
    } else {
      await load();
    }
  };

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageHeader
          title="Notifications"
          description="Project approval updates, booking alerts, and inventory verification notices."
        />
        <div className="flex items-center gap-2">
          <Button
            variant={unreadOnly ? 'default' : 'outline'}
            size="sm"
            onClick={() => setUnreadOnly((v) => !v)}
          >
            Unread ({unreadCount})
          </Button>
          {unreadCount > 0 ? (
            <Button variant="outline" size="sm" onClick={() => void handleMarkAllRead()}>
              <CheckCheck className="mr-1.5 h-4 w-4" /> Mark All Read
            </Button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading notifications...</Card>
      ) : items.length === 0 ? (
        <Card className="space-y-2 p-10 text-center">
          <Bell className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <p className="text-sm font-medium">You&apos;re all caught up</p>
          <p className="text-xs text-muted-foreground">No notifications to display.</p>
        </Card>
      ) : (
        <Card className="divide-y divide-border">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => void handleOpen(n)}
              className={cn(
                'flex w-full items-start justify-between gap-4 p-4 text-left text-xs hover:bg-muted/40',
                !n.is_read && 'bg-primary/5',
              )}
            >
              <div className="space-y-1">
                <p className={cn('text-sm', !n.is_read ? 'font-semibold' : 'font-medium')}>
                  {n.title}
                </p>
                {n.message ? <p className="text-muted-foreground">{n.message}</p> : null}
              </div>
              <span className="shrink-0 text-muted-foreground">
                {new Date(n.created_at).toLocaleString('en-IN')}
              </span>
            </button>
          ))}
        </Card>
      )}
    </PageContainer>
  );
}
