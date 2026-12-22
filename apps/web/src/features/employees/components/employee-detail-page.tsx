'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  LogOut,
  Send,
  Shield,
  Users,
} from 'lucide-react';
import type { EmployeeDetailRecord } from '@real-estate/shared';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatRelativeTime } from '@/features/super-admin-dashboard/utils/dashboard-utils';
import { employeesApi } from '../api/employees-api';
import { EditEmployeeModal, ImpersonateEmployeeModal } from './employee-modals';

export function EmployeeDetailPage({ employeeId }: { employeeId: number }) {
  const [employee, setEmployee] = React.useState<EmployeeDetailRecord | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);
  const [impersonateOpen, setImpersonateOpen] = React.useState(false);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadDetail = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const detail = await employeesApi.getById(employeeId);
      setEmployee(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load employee details');
    } finally {
      setIsLoading(false);
    }
  }, [employeeId]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleForceLogout = async () => {
    if (!employee) return;
    try {
      const res = await employeesApi.forceLogout(employee.id);
      showToast(`Revoked ${res.sessions_revoked} active session(s)`);
      void loadDetail();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Force logout failed');
    }
  };

  const handleResendInvite = async () => {
    if (!employee) return;
    try {
      const res = await employeesApi.resendInvite(employee.id);
      showToast(`Invite resent to ${res.sent_to}`);
      void loadDetail();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to resend invite');
    }
  };

  if (isLoading) {
    return (
      <PageContainer className="max-w-[1200px] space-y-5">
        <div className="h-16 animate-pulse rounded-xl bg-muted/60" />
        <div className="h-64 animate-pulse rounded-xl bg-muted/60" />
      </PageContainer>
    );
  }

  if (error || !employee) {
    return (
      <PageContainer className="max-w-[1200px]">
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-sm font-semibold text-destructive">
              {error ?? 'Employee not found'}
            </p>
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href="/city-admin/employees">Back to Employees</Link>
            </Button>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const fullName = `${employee.first_name} ${employee.last_name}`.trim();

  return (
    <PageContainer className="max-w-[1200px] space-y-5">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="sm">
          <Link href="/city-admin/employees" className="gap-1.5">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${fullName} · ${employee.employee_code}`}
        description={`${employee.role.name} · ${employee.city.name} (${employee.city.state_code})`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {employee.status === 'pending_setup' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleResendInvite()}
                className="gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                Resend Invite
              </Button>
            ) : null}
            {employee.status === 'active' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setImpersonateOpen(true)}
                className="gap-1.5"
              >
                <Eye className="h-3.5 w-3.5" />
                Impersonate
              </Button>
            ) : null}
            <Button type="button" size="sm" onClick={() => setEditOpen(true)}>
              Edit Profile
            </Button>
          </div>
        }
      />

      {toast ? (
        <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs font-medium text-foreground">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
          <span>{toast}</span>
        </div>
      ) : null}

      {/* Basic Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            Basic Info
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Email</p>
            <p className="text-sm font-medium text-foreground">{employee.email}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Mobile</p>
            <p className="text-sm font-medium text-foreground">{employee.mobile}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Role</p>
            <p className="text-sm font-medium text-foreground">{employee.role.name}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Manager</p>
            <p className="text-sm font-medium text-foreground">
              {employee.manager?.name ?? 'None'}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Status</p>
            <p className="text-sm font-medium capitalize text-foreground">
              {employee.status.replace('_', ' ')}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">2FA</p>
            <p className="text-sm font-medium text-foreground">
              {employee.twofa_enabled ? 'Enabled' : 'Not enabled'}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Last Login</p>
            <p className="text-sm font-medium text-foreground">
              {employee.last_login_at
                ? `${formatRelativeTime(employee.last_login_at)} · ${employee.last_login_ip ?? '—'}`
                : 'Never'}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Created By</p>
            <p className="text-sm font-medium text-foreground">
              {employee.created_by?.name ?? 'City Admin'}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Performance (Last 30 days) */}
      <Card>
        <CardHeader>
          <CardTitle>Performance (Last 30 days)</CardTitle>
          <CardDescription>Role-scoped metrics in {employee.city.name}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-border bg-muted/20 p-4">
            <p className="text-xs text-muted-foreground">Leads Assigned</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {employee.performance.leads_assigned}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-muted/20 p-4">
            <p className="text-xs text-muted-foreground">Site Visits</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {employee.performance.site_visits_scheduled}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-muted/20 p-4">
            <p className="text-xs text-muted-foreground">Bookings</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {employee.performance.bookings_confirmed}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-muted/20 p-4">
            <p className="text-xs text-muted-foreground">Conversion</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {employee.performance.conversion_percent.toFixed(2)}%
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Active Sessions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4" />
              Active Sessions ({employee.active_sessions.length})
            </CardTitle>
          </div>
          {employee.active_sessions.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleForceLogout()}
              className="gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" />
              Force Logout All
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {employee.active_sessions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No active sessions.</p>
          ) : (
            <div className="divide-y divide-border">
              {employee.active_sessions.map((session) => (
                <div
                  key={session.id}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <span className="font-medium text-foreground">
                    {session.device} · {session.ip_address}
                  </span>
                  <span className="text-muted-foreground">
                    {formatRelativeTime(session.last_active_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Audit Log */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Audit Log</CardTitle>
        </CardHeader>
        <CardContent>
          {employee.recent_audit_logs.length === 0 ? (
            <p className="text-xs text-muted-foreground">No audit events recorded yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {employee.recent_audit_logs.map((log) => (
                <div key={log.id} className="flex items-center justify-between py-2 text-xs">
                  <span className="font-medium text-foreground">
                    {log.summary}
                    {log.actor_name ? ` (by ${log.actor_name})` : ''}
                  </span>
                  <span className="text-muted-foreground">
                    {formatRelativeTime(log.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <EditEmployeeModal
        employee={editOpen ? employee : null}
        managers={[]}
        onOpenChange={setEditOpen}
        onSuccess={(msg) => {
          showToast(msg);
          void loadDetail();
        }}
      />

      <ImpersonateEmployeeModal
        employee={impersonateOpen ? employee : null}
        onOpenChange={setImpersonateOpen}
        onSuccess={(msg) => showToast(msg)}
      />
    </PageContainer>
  );
}
