'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  LogOut,
  Monitor,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { ErrorState, LoadingState } from '@/components/common/states';
import {
  customerLogoutAll,
  fetchCustomerProfile,
  fetchCustomerSessions,
  revokeCustomerSession,
} from '../api/customer-account.api';
import { formatPortalDate } from '../utils/portal-helpers';

interface ProfileQuickDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ProfileQuickDrawer({ open, onOpenChange }: ProfileQuickDrawerProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [revokingId, setRevokingId] = React.useState<number | null>(null);
  const [loggingOutAll, setLoggingOutAll] = React.useState(false);

  const profileQuery = useQuery({
    queryKey: ['customer-account', 'profile'],
    queryFn: fetchCustomerProfile,
    enabled: open,
  });

  const sessionsQuery = useQuery({
    queryKey: ['customer-account', 'sessions'],
    queryFn: fetchCustomerSessions,
    enabled: open,
  });

  const profile = profileQuery.data;
  const sessions = sessionsQuery.data?.sessions ?? [];

  const handleRevoke = async (id: number) => {
    setRevokingId(id);
    try {
      await revokeCustomerSession(id);
      await sessionsQuery.refetch();
    } finally {
      setRevokingId(null);
    }
  };

  const handleLogoutAll = async () => {
    setLoggingOutAll(true);
    try {
      await customerLogoutAll();
    } catch {
      // ignore if already expired
    }
    queryClient.removeQueries({ queryKey: ['customer-account'] });
    onOpenChange(false);
    router.replace('/');
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        side="right"
        className="flex h-full w-full max-w-md flex-col overflow-hidden border-l border-border bg-card p-0"
      >
        <div className="border-b border-border px-6 py-5 pr-12">
          <DrawerHeader>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
              Account &amp; Devices
            </p>
            <DrawerTitle className="text-xl font-bold text-foreground">
              Profile &amp; Sessions
            </DrawerTitle>
          </DrawerHeader>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {profileQuery.isLoading ? (
            <LoadingState label="Loading profile..." />
          ) : profileQuery.isError || !profile ? (
            <ErrorState onRetry={() => void profileQuery.refetch()} />
          ) : (
            <div className="space-y-3 rounded-xl border border-border bg-portal-surface-low p-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Full Name</span>
                <span className="font-semibold text-foreground">{profile.name}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Customer ID</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                  {profile.customer_code}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Verified Mobile</span>
                <span className="font-mono text-xs tabular-nums text-foreground">
                  {profile.mobile ?? '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Verified Email</span>
                <span className="inline-flex min-w-0 items-center gap-1 truncate font-mono text-xs text-emerald-verified">
                  <span className="truncate">{profile.email}</span>
                  {profile.email_verified ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : null}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">City</span>
                <span className="font-semibold text-foreground">{profile.city?.name ?? '—'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Member Since</span>
                <span className="text-xs text-foreground">
                  {formatPortalDate(profile.created_at)}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Active Sessions ({sessions.length})
            </p>
            {sessionsQuery.isLoading ? (
              <LoadingState label="Loading sessions..." />
            ) : sessions.length === 0 ? (
              <p className="rounded-xl border border-border bg-portal-surface-low p-3.5 text-xs text-muted-foreground">
                No active sessions found.
              </p>
            ) : (
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-portal-surface-low">
                {sessions.map((s) => {
                  const Icon =
                    s.device_type === 'mobile'
                      ? Smartphone
                      : s.device_type === 'tablet'
                        ? Tablet
                        : Monitor;
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">
                            {s.is_current ? 'This device' : `${s.device_type.toUpperCase()} session`}
                            {s.ip_address ? ` · ${s.ip_address}` : ''}
                          </p>
                          <p className="text-muted-foreground">
                            Started {formatPortalDate(s.created_at)}
                          </p>
                        </div>
                      </div>
                      {s.is_current ? (
                        <span className="shrink-0 rounded-full bg-emerald-tint px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-tint-foreground">
                          CURRENT
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={revokingId === s.id}
                          onClick={() => void handleRevoke(s.id)}
                          className="h-7 px-2 text-xs"
                        >
                          {revokingId === s.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            'Logout'
                          )}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-border bg-card px-6 py-4">
          <Button asChild className="w-full">
            <Link href="/account/profile" onClick={() => onOpenChange(false)}>
              Edit Profile &amp; Email
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={loggingOutAll}
            onClick={() => void handleLogoutAll()}
            className="w-full text-destructive hover:text-destructive"
          >
            {loggingOutAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
            Sign Out of All Devices
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
