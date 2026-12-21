'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Edit,
  History,
  LogOut,
  Mail,
  Monitor,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  formatISTDateTime,
  formatRelativeLogin,
  formatRoleLabel,
} from '../data/mock-external-users-data';
import { useExternalUsersStore } from '../stores/external-users-store';
import { EditExternalUserModal } from './external-user-modals';

interface ExternalUserDetailPageProps {
  userId: number;
}

export function ExternalUserDetailPage({ userId }: ExternalUserDetailPageProps) {
  const records = useExternalUsersStore((s) => s.records);
  const auditLogs = useExternalUsersStore((s) => s.auditLogs);
  const loadExternalUsers = useExternalUsersStore((s) => s.loadExternalUsers);
  const updateExternalUserAsync = useExternalUsersStore((s) => s.updateExternalUserAsync);
  const resendInviteAsync = useExternalUsersStore((s) => s.resendInviteAsync);
  const forceLogoutAsync = useExternalUsersStore((s) => s.forceLogoutAsync);

  React.useEffect(() => {
    void loadExternalUsers(true);
  }, [loadExternalUsers]);

  const [editOpen, setEditOpen] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const showNotice = React.useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3200);
  }, []);

  const record = records.find((r) => r.id === userId);
  const userLogs = React.useMemo(
    () => auditLogs.filter((l) => l.user_id === userId).slice(0, 15),
    [auditLogs, userId],
  );

  if (!record) {
    return (
      <PageContainer className="max-w-4xl space-y-4">
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link href="/super-admin/users/external">
            <ArrowLeft className="h-4 w-4" />
            Back to External Users
          </Link>
        </Button>
        <Card className="p-10 text-center">
          <p className="text-base font-semibold">User not found</p>
        </Card>
      </PageContainer>
    );
  }

  const fullName = `${record.first_name} ${record.last_name}`.trim();
  const roleLabel = formatRoleLabel(record.role);
  const twofaPolicyLabel = record.role === 'accountant' ? 'mandatory' : 'optional';

  return (
    <PageContainer className="max-w-6xl space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
          <Link href={`/super-admin/users/external?role=${record.role}`}>
            <ArrowLeft className="h-4 w-4" />
            Back to External Users
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${fullName} · ${roleLabel}`}
        description={`${record.employee_code} · ${record.email} · ${record.mobile} · Central role (no city)`}
        className="border-b-0 pb-0"
        actions={
          record.status !== 'deleted' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setEditOpen(true)}
            >
              <Edit className="h-3.5 w-3.5" />
              Edit
            </Button>
          ) : null
        }
      />

      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-4 py-2.5 text-xs font-medium text-success"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
              <UserCheck className="h-5 w-5" />
            </span>
            <div>
              <CardTitle>Basic Info</CardTitle>
              <CardDescription>Central role account metadata</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-border pt-2 text-sm">
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Employee Code</span>
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{record.employee_code}</code>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Role</span>
              <span className="font-medium text-foreground">{roleLabel}</span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Status</span>
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize',
                  record.status === 'active'
                    ? 'bg-success/10 text-success'
                    : record.status === 'pending_setup'
                      ? 'bg-warning/15 text-warning'
                      : 'bg-muted text-muted-foreground',
                )}
              >
                {record.status.replace('_', ' ')}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">2FA</span>
              <span className="inline-flex items-center gap-1 font-medium">
                {record.twofa_enabled ? (
                  <>
                    <ShieldCheck className="h-4 w-4 text-success" />
                    Enabled ({twofaPolicyLabel})
                  </>
                ) : (
                  `Not enabled (${twofaPolicyLabel})`
                )}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Last Login</span>
              <span className="tabular-nums text-foreground">
                {formatRelativeLogin(record.last_login_at)}
                {record.last_login_ip ? ` · ${record.last_login_ip}` : ''}
              </span>
            </div>
            <div className="flex justify-between py-2.5">
              <span className="text-muted-foreground">Created</span>
              <span className="tabular-nums text-xs text-foreground">
                {formatISTDateTime(record.created_at)} · by {record.created_by}
              </span>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
                  <Mail className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle>Invite History</CardTitle>
                  <CardDescription>
                    Single-use link ({twofaPolicyLabel} 2FA flow)
                  </CardDescription>
                </div>
              </div>
              {record.status === 'pending_setup' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void resendInviteAsync(record.id).then((res) => {
                      if (res.ok) showNotice(`Invite resent to ${record.email}`);
                      else showNotice(res.error ?? 'Could not resend invite');
                    });
                  }}
                >
                  Resend Invite
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-1.5 pt-4 text-sm">
              <p className="text-muted-foreground">
                Sent: <span className="text-foreground">{formatISTDateTime(record.invite_status.sent_at)}</span>
              </p>
              <p className="text-muted-foreground">
                Completed:{' '}
                <span className="text-foreground">
                  {record.invite_status.completed_at
                    ? formatISTDateTime(record.invite_status.completed_at)
                    : 'Not completed yet'}
                </span>
              </p>
              <p className="text-muted-foreground">
                Resends: <span className="tabular-nums text-foreground">{record.invite_status.resends}</span>
              </p>
              {record.status === 'pending_setup' ? (
                <div className="pt-2">
                  <Button asChild size="sm" variant="link" className="h-auto p-0 text-xs">
                    <Link href={`/invite/${record.invite_status.invite_token}`}>
                      Open role-aware invite setup preview →
                    </Link>
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
                  <Monitor className="h-5 w-5" />
                </span>
                <div>
                  <CardTitle>Active Sessions ({record.active_sessions.length})</CardTitle>
                  <CardDescription>Signed-in devices & IPs</CardDescription>
                </div>
              </div>
              {record.active_sessions.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="gap-1.5"
                  onClick={() => {
                    void forceLogoutAsync(record.id).then((res) => {
                      if (res.ok) showNotice(`Revoked ${res.sessionsRevoked ?? 0} session(s)`);
                      else showNotice(res.error ?? 'Could not revoke sessions');
                    });
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Force Logout All
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="divide-y divide-border pt-2 text-sm">
              {record.active_sessions.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">No active sessions</p>
              ) : (
                record.active_sessions.map((sess) => (
                  <div key={sess.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-medium text-foreground">{sess.device}</p>
                      <p className="text-xs text-muted-foreground">{sess.ip_address}</p>
                    </div>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {formatRelativeLogin(sess.last_active_at)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/60">
            <History className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>Recent Audit Log</CardTitle>
            <CardDescription>All account, invite, and status events</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-border pt-2 text-sm">
          {userLogs.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground">No audit history</p>
          ) : (
            userLogs.map((log) => (
              <div key={log.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-medium text-foreground">{log.summary}</span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {formatISTDateTime(log.timestamp)} · {log.actor}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <EditExternalUserModal
        record={editOpen ? record : null}
        onOpenChange={setEditOpen}
        onSubmit={async (id, input) => {
          const res = await updateExternalUserAsync(id, input);
          if (res.ok) showNotice('User updated');
          return res;
        }}
      />
    </PageContainer>
  );
}
