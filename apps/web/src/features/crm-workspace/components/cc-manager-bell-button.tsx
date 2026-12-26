'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import {
  cceAccountApi,
  ccmAccountApi,
  seAccountApi,
  smAccountApi,
  type CrmAccountApi,
} from '../api/cc-manager-account.api';
import { formatRelativeTime } from '../utils/cc-manager-dashboard.utils';

export interface CrmBellButtonConfig {
  api: CrmAccountApi;
  queryKeyPrefix: string;
  notificationsHref: string;
}

const DEFAULT_CCM_BELL_CONFIG: CrmBellButtonConfig = {
  api: ccmAccountApi,
  queryKeyPrefix: 'ccm-account',
  notificationsHref: '/crm/cc-manager/account?tab=notifications',
};

const CCE_BELL_CONFIG: CrmBellButtonConfig = {
  api: cceAccountApi,
  queryKeyPrefix: 'cce-account',
  notificationsHref: '/crm/cc-executive/account?tab=notifications',
};

export function CcManagerBellButton({ config = DEFAULT_CCM_BELL_CONFIG }: { config?: CrmBellButtonConfig }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const recentQuery = useQuery({
    queryKey: [config.queryKeyPrefix, 'notifications-recent'],
    queryFn: config.api.fetchRecentNotifications,
    staleTime: 30 * 1000,
  });

  React.useEffect(() => {
    if (!open) return undefined;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const unread = recentQuery.data?.unread_count ?? 0;
  const badge = recentQuery.data?.badge_display ?? (unread > 99 ? '99+' : String(unread));
  const items = recentQuery.data?.notifications ?? [];

  const handleClickItem = async (id: number, link: string, isRead: boolean) => {
    setOpen(false);
    if (!isRead) {
      await config.api.markNotificationRead(id).catch(() => undefined);
      await queryClient.invalidateQueries({ queryKey: [config.queryKeyPrefix, 'notifications'] });
      await queryClient.invalidateQueries({ queryKey: [config.queryKeyPrefix, 'notifications-recent'] });
    }
    router.push(link);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:border-gold"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 ? (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 font-mono text-[10px] font-bold text-white">
            {badge}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-foreground">
              Notifications ({unread})
            </span>
            <Link
              href={config.notificationsHref}
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-gold-bronze hover:underline"
            >
              View All
            </Link>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-muted-foreground">No notifications yet</p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => void handleClickItem(n.id, n.link, n.is_read)}
                    className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-portal-surface-low ${
                      n.is_read ? '' : 'bg-gold-tint/30'
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        n.is_read ? 'bg-border' : 'bg-gold'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">{n.title}</p>
                      <p className="line-clamp-2 text-[11px] text-muted-foreground">{n.message}</p>
                      <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                        {formatRelativeTime(n.created_at)}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

const SE_BELL_CONFIG: CrmBellButtonConfig = {
  api: seAccountApi,
  queryKeyPrefix: 'se-account',
  notificationsHref: '/crm/sales-executive/account?tab=notifications',
};

export function CcExecutiveBellButton() {
  return <CcManagerBellButton config={CCE_BELL_CONFIG} />;
}

const SM_BELL_CONFIG: CrmBellButtonConfig = {
  api: smAccountApi,
  queryKeyPrefix: 'sm-account',
  notificationsHref: '/crm/sales-manager/account?tab=notifications',
};

export function SalesExecutiveBellButton() {
  return <CcManagerBellButton config={SE_BELL_CONFIG} />;
}

export function SalesManagerBellButton() {
  return <CcManagerBellButton config={SM_BELL_CONFIG} />;
}
