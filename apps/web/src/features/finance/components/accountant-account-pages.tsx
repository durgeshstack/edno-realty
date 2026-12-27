'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, ShieldCheck } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface ProfileData {
  id: number;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  role_slug: string;
  twofa_enabled: boolean;
}

interface SessionItem {
  id: number;
  ip_address: string;
  user_agent: string;
  created_at: string | null;
}

interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string | null;
}

export function AccountantProfilePage() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['acc-account', 'profile'],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<ProfileData>>('/finance/account/profile')).data,
  });

  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [mobile, setMobile] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (q.data) {
      setFirstName(q.data.first_name);
      setLastName(q.data.last_name);
      setMobile(q.data.mobile);
    }
  }, [q.data]);

  return (
    <PageContainer className="space-y-6">
      <PageHeader title="My Profile" description="Manage your personal details (central Accountant account)." />
      {q.isLoading ? <LoadingState label="Loading profile..." /> : q.isError ? <ErrorState onRetry={() => void q.refetch()} /> : (
        <Card className="max-w-xl">
          <CardContent className="p-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSaving(true);
                void apiClient
                  .patch('/finance/account/profile', { first_name: firstName, last_name: lastName, mobile })
                  .then(async () => {
                    await qc.invalidateQueries({ queryKey: ['acc-account', 'profile'] });
                    feedbackModal.success({ title: 'Profile Saved', description: 'Your profile has been updated.' });
                  })
                  .catch((err) => {
                    feedbackModal.error({
                      title: 'Update Failed',
                      description: err instanceof ApiClientError ? err.message : 'Unable to save profile.',
                    });
                  })
                  .finally(() => setSaving(false));
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><Label>First Name *</Label><Input value={firstName} onChange={(e) => setFirstName(e.target.value)} required /></div>
                <div><Label>Last Name</Label><Input value={lastName} onChange={(e) => setLastName(e.target.value)} /></div>
              </div>
              <div><Label>Email (read-only)</Label><Input value={q.data?.email ?? ''} disabled /></div>
              <div><Label>Mobile (10 digits) *</Label><Input value={mobile} maxLength={10} inputMode="numeric" onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} required /></div>
              <div className="text-xs text-muted-foreground">Role: <strong className="capitalize text-foreground">{q.data?.role_slug.replace(/_/g, ' ')}</strong> · Employee Code: <strong className="font-mono text-foreground">{q.data?.employee_code || '—'}</strong></div>
              <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</Button>
            </form>
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}

export function AccountantSecurityPage() {
  const qc = useQueryClient();
  const [curPwd, setCurPwd] = React.useState('');
  const [newPwd, setNewPwd] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const sessionsQ = useQuery({
    queryKey: ['acc-account', 'sessions'],
    queryFn: async () => (await apiClient.get<ApiSuccessResponse<{ sessions: SessionItem[] }>>('/finance/account/sessions')).data,
  });

  return (
    <PageContainer className="space-y-6">
      <PageHeader title="Security & Sessions" description="Change your password and manage active login sessions." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-sm font-bold uppercase"><ShieldCheck className="h-4 w-4" /> Change Password</CardTitle></CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setBusy(true);
                void apiClient
                  .post('/finance/account/change-password', { current_password: curPwd, new_password: newPwd })
                  .then(() => {
                    setCurPwd('');
                    setNewPwd('');
                    feedbackModal.success({ title: 'Password Updated', description: 'Your password has been changed.' });
                  })
                  .catch((err) => {
                    feedbackModal.error({
                      title: 'Change Failed',
                      description: err instanceof ApiClientError ? err.message : 'Unable to change password.',
                    });
                  })
                  .finally(() => setBusy(false));
              }}
              className="space-y-3"
            >
              <div><Label>Current Password *</Label><Input type="password" value={curPwd} onChange={(e) => setCurPwd(e.target.value)} required /></div>
              <div><Label>New Password *</Label><Input type="password" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} required placeholder="Min 8 chars, upper, lower, digit, symbol" /></div>
              <Button type="submit" disabled={busy}>Update Password</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-sm font-bold uppercase">Active Sessions</CardTitle>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void apiClient.post('/finance/account/sessions/revoke-all').then(async () => {
                  await qc.invalidateQueries({ queryKey: ['acc-account', 'sessions'] });
                  feedbackModal.success({ title: 'Sessions Revoked', description: 'All active sessions revoked.' });
                });
              }}
            >
              Revoke All
            </Button>
          </CardHeader>
          <CardContent>
            {sessionsQ.isLoading ? <LoadingState label="Loading sessions..." /> : (sessionsQ.data?.sessions ?? []).length === 0 ? (
              <EmptyState title="No active sessions found" />
            ) : (
              <div className="space-y-2 text-xs">
                {(sessionsQ.data?.sessions ?? []).map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{s.ip_address || 'Unknown IP'}</p>
                      <p className="truncate text-muted-foreground">{s.user_agent || 'Browser'}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-[11px] text-destructive"
                      onClick={() => {
                        void apiClient.delete(`/finance/account/sessions/${s.id}`).then(() =>
                          qc.invalidateQueries({ queryKey: ['acc-account', 'sessions'] }),
                        );
                      }}
                    >
                      Revoke
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}

export function AccountantNotificationsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = React.useState<'all' | 'unread'>('all');

  const q = useQuery({
    queryKey: ['acc-account', 'notifications', filter],
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<{ notifications: NotificationItem[] }>>('/finance/account/notifications', {
        params: { filter },
      })).data,
  });

  const items = q.data?.notifications ?? [];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Commission, payout, clawback, invoice, and system alerts."
        actions={
          <div className="flex gap-2">
            <Button size="sm" variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>All</Button>
            <Button size="sm" variant={filter === 'unread' ? 'default' : 'outline'} onClick={() => setFilter('unread')}>Unread</Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void apiClient.post('/finance/account/notifications/read-all').then(() =>
                  qc.invalidateQueries({ queryKey: ['acc-account', 'notifications'] }),
                );
              }}
            >
              <CheckCheck className="mr-1.5 h-3.5 w-3.5" /> Mark All Read
            </Button>
          </div>
        }
      />
      <Card>
        <CardContent className="p-4">
          {q.isLoading ? <LoadingState label="Loading notifications..." /> : q.isError ? <ErrorState onRetry={() => void q.refetch()} /> : items.length === 0 ? (
            <EmptyState title="No notifications" />
          ) : (
            <div className="space-y-2 text-xs">
              {items.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    'flex items-start justify-between gap-3 rounded-lg border px-4 py-3',
                    n.is_read ? 'border-border bg-background' : 'border-primary/40 bg-primary/5',
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <Bell className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <div>
                      <p className="font-semibold text-foreground">{n.title}</p>
                      <p className="text-muted-foreground">{n.message}</p>
                    </div>
                  </div>
                  {!n.is_read ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 shrink-0 text-[11px]"
                      onClick={() => {
                        void apiClient.post(`/finance/account/notifications/${n.id}/read`).then(() =>
                          qc.invalidateQueries({ queryKey: ['acc-account', 'notifications'] }),
                        );
                      }}
                    >
                      Mark Read
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
