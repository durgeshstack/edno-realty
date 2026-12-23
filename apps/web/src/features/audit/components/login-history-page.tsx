'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, FileSpreadsheet, Search } from 'lucide-react';
import { AUDIT_DEFAULT_PAGE_SIZE, type DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { cityAuditApi } from '../api/audit-api';
import { exportLoginHistoryExcel, formatAuditIST } from '../lib/audit-export';
import { useAuditStore } from '../stores/audit-store';
import type { LoginHistoryItem } from '../types';

const STATUS_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'success', label: 'Success' },
  { value: 'failed', label: 'Failed' },
];

const USER_TYPE_OPTIONS: DropdownOption<string>[] = [
  { value: 'all', label: 'All User Types' },
  { value: 'user', label: 'Internal / Admin User' },
  { value: 'builder', label: 'Builder' },
  { value: 'partner', label: 'Partner' },
  { value: 'customer', label: 'Customer' },
];

export function LoginHistoryPage(): React.JSX.Element {
  const authUser = useAuthStore((s) => s.user);
  const isCityAdmin = authUser?.role === 'city_admin';
  const activePersona = useAuditStore((s) => s.activePersona);
  const loginHistory = useAuditStore((s) => s.loginHistory);
  const isLoading = useAuditStore((s) => s.isLoading);
  const loadAudit = useAuditStore((s) => s.loadAudit);
  const recordExportAuditAsync = useAuditStore((s) => s.recordExportAuditAsync);

  const [cityRows, setCityRows] = React.useState<LoginHistoryItem[]>([]);
  const [cityTotal, setCityTotal] = React.useState(0);
  const [cityTotalPages, setCityTotalPages] = React.useState(1);
  const [cityName, setCityName] = React.useState<string>('own city');
  const [cityLoading, setCityLoading] = React.useState(false);

  const [search, setSearch] = React.useState('');
  const [userType, setUserType] = React.useState('all');
  const [status, setStatus] = React.useState('all');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [notice, setNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isCityAdmin) {
      void loadAudit(true);
    }
  }, [isCityAdmin, loadAudit]);

  React.useEffect(() => {
    if (!isCityAdmin) return;
    let active = true;
    setCityLoading(true);
    void cityAuditApi
      .listLoginHistory({
        search: search.trim() || undefined,
        status: status !== 'all' ? status : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        limit: AUDIT_DEFAULT_PAGE_SIZE,
      })
      .then((res) => {
        if (!active) return;
        setCityRows(res.data);
        setCityTotal(res.pagination.total);
        setCityTotalPages(res.pagination.total_pages);
        setCityName(res.city.name);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setCityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isCityAdmin, search, status, dateFrom, dateTo, page]);

  // Role scoping: Super Admin sees all; others see own logins only
  const filtered = React.useMemo(() => {
    return loginHistory
      .filter((r) => {
        if (activePersona.role !== 'super_admin' && r.user_id !== activePersona.id) return false;
        if (userType !== 'all' && r.user_type !== userType) return false;
        if (status !== 'all' && r.status !== status) return false;
        if (dateFrom && r.created_at.slice(0, 10) < dateFrom) return false;
        if (dateTo && r.created_at.slice(0, 10) > dateTo) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            r.user_name.toLowerCase().includes(q) ||
            r.user_email.toLowerCase().includes(q) ||
            (r.failure_reason?.toLowerCase().includes(q) ?? false)
          );
        }
        return true;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [loginHistory, activePersona, userType, status, dateFrom, dateTo, search]);

  const effectiveTotal = isCityAdmin ? cityTotal : filtered.length;
  const totalPages = isCityAdmin
    ? cityTotalPages
    : Math.max(1, Math.ceil(filtered.length / AUDIT_DEFAULT_PAGE_SIZE));
  const paged = isCityAdmin
    ? cityRows
    : filtered.slice(
        (page - 1) * AUDIT_DEFAULT_PAGE_SIZE,
        page * AUDIT_DEFAULT_PAGE_SIZE,
      );

  const columns: DataTableColumn<LoginHistoryItem>[] = [
    {
      key: 'date',
      header: 'Date / Time (IST)',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">{formatAuditIST(row.created_at)}</span>
      ),
    },
    {
      key: 'user',
      header: 'User',
      cell: (row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{row.user_name}</p>
          <p className="text-[11px] text-muted-foreground">{row.user_email}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span
          className={cn(
            'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize',
            row.status === 'success'
              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
          )}
        >
          {row.status}
        </span>
      ),
    },
    {
      key: 'ip',
      header: 'IP Address',
      cell: (row) => <span className="font-mono text-xs text-muted-foreground">{row.ip_address}</span>,
    },
    {
      key: 'reason',
      header: 'Failure Reason',
      cell: (row) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.failure_reason ?? '—'}
        </span>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/admin/audit-logs">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Audit Logs
        </Link>
      </Button>

      <PageHeader
        title={isCityAdmin ? `Login History · ${cityName}` : 'Login History'}
        description={
          isCityAdmin
            ? `Authentication attempts for ${cityName} internal users only.`
            : `Authentication attempts (success and failed) scoped to ${activePersona.role.replace(/_/g, ' ')}.`
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (isCityAdmin) {
                void cityAuditApi
                  .exportLoginHistoryExcel({
                    search: search.trim() || undefined,
                    status: status !== 'all' ? status : undefined,
                    date_from: dateFrom || undefined,
                    date_to: dateTo || undefined,
                  })
                  .then((fileName) => {
                    setNotice(`Exported ${fileName}.`);
                  })
                  .catch((err: unknown) => {
                    setNotice(err instanceof Error ? err.message : 'Export failed.');
                  });
                return;
              }
              const fileName = exportLoginHistoryExcel(filtered);
              void recordExportAuditAsync('login_history', fileName, filtered.length).then((res) => {
                setNotice(
                  res.ok
                    ? `Exported ${fileName} (${filtered.length} rows).`
                    : `Exported ${fileName}, audit log error: ${res.error ?? ''}`,
                );
              });
            }}
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
          </Button>
        }
      />

      {notice ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">
          {notice}
        </div>
      ) : null}

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1">
          <Label className="text-xs">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, email, reason..."
              className="pl-8"
            />
          </div>
        </div>
        {!isCityAdmin ? (
          <div className="space-y-1">
            <Label className="text-xs">User Type</Label>
            <StaticDropdown<string>
              options={USER_TYPE_OPTIONS}
              value={userType}
              onChange={(v) => setUserType(typeof v === 'string' ? v : 'all')}
            />
          </div>
        ) : null}
        <div className="space-y-1">
          <Label className="text-xs">Status</Label>
          <StaticDropdown<string>
            options={STATUS_OPTIONS}
            value={status}
            onChange={(v) => setStatus(typeof v === 'string' ? v : 'all')}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="lh-from" className="text-xs">From</Label>
          <Input id="lh-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="lh-to" className="text-xs">To</Label>
          <Input id="lh-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={paged}
        rowKey={(r) => String(r.id)}
        isLoading={isCityAdmin ? cityLoading : isLoading && loginHistory.length === 0}
        pagination={{ page, totalPages, total: effectiveTotal, onPageChange: setPage }}
        emptyTitle="No login history found"
      />
    </PageContainer>
  );
}
