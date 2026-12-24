'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AUDIT_ACCOUNTANT_ENTITY_TYPES,
  AUDIT_DEFAULT_PAGE_SIZE,
  AUDIT_MAX_EXPORT_ROWS,
  resolveAuditReadScope,
  type DropdownOption,
} from '@real-estate/shared';
import { Eye, FileSpreadsheet, History, Search, ShieldAlert } from 'lucide-react';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/stores/auth-store';
import { cityAuditApi } from '../api/audit-api';
import {
  AUDIT_ACTION_OPTIONS,
  AUDIT_ENTITY_OPTIONS,
  AUDIT_ROLE_PERSONAS,
  AUDIT_USER_TYPE_OPTIONS,
} from '../data/mock-audit-data';
import { exportAuditLogsExcel, formatAuditIST } from '../lib/audit-export';
import { useAuditStore } from '../stores/audit-store';
import type { AuditLogItem, AuditRolePersona } from '../types';
import { AuditDetailModal } from './audit-detail-modal';

const ROLE_OPTIONS: DropdownOption<string>[] = AUDIT_ROLE_PERSONAS.map((p) => ({
  value: p.role,
  label: p.label,
}));

export function AuditLogsPage(): React.JSX.Element {
  const authUser = useAuthStore((s) => s.user);
  const isCityAdmin = authUser?.role === 'city_admin';
  const activePersona = useAuditStore((s) => s.activePersona);
  const setActivePersona = useAuditStore((s) => s.setActivePersona);
  const auditLogs = useAuditStore((s) => s.auditLogs);
  const isLoading = useAuditStore((s) => s.isLoading);
  const loadAudit = useAuditStore((s) => s.loadAudit);
  const recordExportAuditAsync = useAuditStore((s) => s.recordExportAuditAsync);

  const [cityRows, setCityRows] = React.useState<AuditLogItem[]>([]);
  const [cityTotal, setCityTotal] = React.useState(0);
  const [cityTotalPages, setCityTotalPages] = React.useState(1);
  const [cityName, setCityName] = React.useState<string>('your city');
  const [cityLoading, setCityLoading] = React.useState(false);

  const [search, setSearch] = React.useState('');
  const [dateFrom, setDateFrom] = React.useState(() =>
    isCityAdmin ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) : '2026-12-14',
  );
  const [dateTo, setDateTo] = React.useState(() =>
    isCityAdmin ? new Date().toISOString().slice(0, 10) : '2026-12-21',
  );
  const [userType, setUserType] = React.useState('all');
  const [entityType, setEntityType] = React.useState('all');
  const [entityIdInput, setEntityIdInput] = React.useState('');
  const [action, setAction] = React.useState('all');
  const [ipFilter, setIpFilter] = React.useState('');
  const [impersonationOnly, setImpersonationOnly] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [selected, setSelected] = React.useState<AuditLogItem | null>(null);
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
      .listAuditLogs({
        search: search.trim() || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        user_type: userType !== 'all' ? userType : undefined,
        entity_type: entityType !== 'all' ? entityType : undefined,
        entity_id: entityIdInput.trim() ? Number(entityIdInput.trim()) : undefined,
        action: action !== 'all' ? action : undefined,
        ip_address: ipFilter.trim() || undefined,
        impersonation_only: impersonationOnly || undefined,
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
  }, [
    isCityAdmin,
    search,
    dateFrom,
    dateTo,
    userType,
    entityType,
    entityIdInput,
    action,
    ipFilter,
    impersonationOnly,
    page,
  ]);

  const effectiveRole = isCityAdmin ? 'city_admin' : activePersona.role;
  const scope = resolveAuditReadScope({ role: effectiveRole });

  const filtered = React.useMemo(() => {
    if (scope === 'none') return [];
    return auditLogs
      .filter((row) => {
        if (scope === 'city' && activePersona.city_id && row.city_id !== activePersona.city_id) {
          return false;
        }
        if (
          scope === 'finance' &&
          !(AUDIT_ACCOUNTANT_ENTITY_TYPES as readonly string[]).includes(row.entity_type)
        ) {
          return false;
        }
        if (dateFrom && row.created_at.slice(0, 10) < dateFrom) return false;
        if (dateTo && row.created_at.slice(0, 10) > dateTo) return false;
        if (userType !== 'all' && row.user_type !== userType) return false;
        if (entityType !== 'all' && row.entity_type !== entityType) return false;
        if (entityIdInput.trim() && String(row.entity_id) !== entityIdInput.trim()) return false;
        if (action !== 'all' && row.action !== action) return false;
        if (ipFilter.trim() && !row.ip_address.includes(ipFilter.trim())) return false;
        if (impersonationOnly && !row.impersonator_id) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            row.entity_label.toLowerCase().includes(q) ||
            row.user_name.toLowerCase().includes(q) ||
            row.entity_type.toLowerCase().includes(q) ||
            String(row.entity_id) === q
          );
        }
        return true;
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [
    auditLogs,
    scope,
    activePersona.city_id,
    dateFrom,
    dateTo,
    userType,
    entityType,
    entityIdInput,
    action,
    ipFilter,
    impersonationOnly,
    search,
  ]);

  const totalCount = isCityAdmin ? cityTotal : filtered.length;
  const totalPages = isCityAdmin
    ? cityTotalPages
    : Math.max(1, Math.ceil(filtered.length / AUDIT_DEFAULT_PAGE_SIZE));
  const pagedRows = isCityAdmin
    ? cityRows
    : filtered.slice(
        (page - 1) * AUDIT_DEFAULT_PAGE_SIZE,
        page * AUDIT_DEFAULT_PAGE_SIZE,
      );

  function handleExportExcel(): void {
    if (isCityAdmin) {
      void cityAuditApi
        .exportAuditLogsExcel({
          search: search.trim() || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          user_type: userType !== 'all' ? userType : undefined,
          entity_type: entityType !== 'all' ? entityType : undefined,
          entity_id: entityIdInput.trim() ? Number(entityIdInput.trim()) : undefined,
          action: action !== 'all' ? action : undefined,
          ip_address: ipFilter.trim() || undefined,
          impersonation_only: impersonationOnly || undefined,
        })
        .then((fileName) => {
          setNotice(`Exported ${fileName} and recorded meta audit entry.`);
        })
        .catch((err: unknown) => {
          setNotice(err instanceof Error ? err.message : 'Export failed.');
        });
      return;
    }
    if (filtered.length > AUDIT_MAX_EXPORT_ROWS) {
      setNotice(`Export limit exceeded (max ${AUDIT_MAX_EXPORT_ROWS.toLocaleString('en-IN')} rows).`);
      return;
    }
    const fileName = exportAuditLogsExcel(
      filtered,
      `date=${dateFrom}..${dateTo}, entity=${entityType}, action=${action}`,
    );
    void recordExportAuditAsync('audit_log', fileName, filtered.length).then((res) => {
      setNotice(
        res.ok
          ? `Exported ${fileName} (${filtered.length} rows) and recorded meta audit entry.`
          : `Exported ${fileName}, but failed to record audit entry: ${res.error ?? ''}`,
      );
    });
  }

  function clearFilters(): void {
    setSearch('');
    setDateFrom(
      isCityAdmin ? new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) : '2026-12-14',
    );
    setDateTo(isCityAdmin ? new Date().toISOString().slice(0, 10) : '2026-12-21');
    setUserType('all');
    setEntityType('all');
    setEntityIdInput('');
    setAction('all');
    setIpFilter('');
    setImpersonationOnly(false);
    setPage(1);
  }

  const columns: DataTableColumn<AuditLogItem>[] = [
    {
      key: 'created_at',
      header: 'Date / Time (IST)',
      cell: (row) => (
        <button
          type="button"
          onClick={() => setSelected(row)}
          className="text-left text-xs text-muted-foreground hover:text-foreground"
        >
          {formatAuditIST(row.created_at)}
        </button>
      ),
    },
    {
      key: 'user',
      header: 'Actor',
      cell: (row) => (
        <button type="button" onClick={() => setSelected(row)} className="text-left">
          <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <span>{row.user_name}</span>
            {row.impersonator_id ? (
              <Eye
                className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                aria-label="Impersonated action"
              />
            ) : null}
            {row.user_type === 'builder' || row.user_type === 'partner' ? (
              <span className="rounded-full border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                {row.user_type}
              </span>
            ) : null}
          </p>
          <p className="text-[11px] text-muted-foreground">{row.user_role}</p>
        </button>
      ),
    },
    {
      key: 'entity',
      header: 'Entity',
      cell: (row) => (
        <button type="button" onClick={() => setSelected(row)} className="text-left">
          <p className="text-sm font-medium text-foreground">{row.entity_label}</p>
          <p className="text-[11px] capitalize text-muted-foreground">
            {row.entity_type.replace(/_/g, ' ')} #{row.entity_id}
          </p>
        </button>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      cell: (row) => (
        <span className="rounded border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px]">
          {row.action}
        </span>
      ),
    },
    {
      key: 'ip',
      header: 'IP Address',
      cell: (row) => <span className="font-mono text-xs text-muted-foreground">{row.ip_address}</span>,
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Immutable record of critical writes, sensitive reads (KYC / bank), impersonated actions, and exports."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isCityAdmin ? (
              <div className="w-60">
                <StaticDropdown<string>
                  options={ROLE_OPTIONS}
                  value={activePersona.role}
                  onChange={(v) =>
                    setActivePersona(((typeof v === 'string' ? v : 'super_admin') as AuditRolePersona['role']))
                  }
                />
              </div>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <Link href="/admin/login-history">
                <History className="mr-1.5 h-4 w-4" /> Login History
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={scope === 'none'}
              onClick={handleExportExcel}
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" /> Export Excel
            </Button>
          </div>
        }
      />

      {isCityAdmin ? (
        <Card className="border-primary/20 bg-primary/5 px-4 py-2.5 text-xs text-muted-foreground">
          Showing audit logs for <span className="font-medium text-foreground">{cityName}</span> entities only. Global configuration changes (roles, settings) are visible to Super Admin only.
        </Card>
      ) : null}

      {notice ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">
          {notice}
        </div>
      ) : null}

      {scope === 'none' ? (
        <Card className="flex flex-col items-center p-10 text-center">
          <ShieldAlert className="h-10 w-10 text-destructive" />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            You don&apos;t have access to this audit log
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Required permission: <span className="font-mono text-xs">audit.view</span>
          </p>
        </Card>
      ) : (
        <>
          <Card className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Search</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Entity label, ID, user..."
                    className="pl-8"
                  />
                </div>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Date Range</Label>
                <DateRangePicker
                  id="al-date-range"
                  from={dateFrom}
                  to={dateTo}
                  onChange={(range) => {
                    setDateFrom(range.from);
                    setDateTo(range.to);
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">User Type</Label>
                <StaticDropdown<string>
                  options={AUDIT_USER_TYPE_OPTIONS}
                  value={userType}
                  onChange={(v) => setUserType(typeof v === 'string' ? v : 'all')}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Entity Type</Label>
                <StaticDropdown<string>
                  options={AUDIT_ENTITY_OPTIONS}
                  value={entityType}
                  onChange={(v) => setEntityType(typeof v === 'string' ? v : 'all')}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="al-entity-id" className="text-xs">Entity ID</Label>
                <Input
                  id="al-entity-id"
                  value={entityIdInput}
                  onChange={(e) => setEntityIdInput(e.target.value)}
                  placeholder="e.g. 100"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Action</Label>
                <StaticDropdown<string>
                  options={AUDIT_ACTION_OPTIONS}
                  value={action}
                  onChange={(v) => setAction(typeof v === 'string' ? v : 'all')}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="al-ip" className="text-xs">IP Address</Label>
                <Input
                  id="al-ip"
                  value={ipFilter}
                  onChange={(e) => setIpFilter(e.target.value)}
                  placeholder="103.21..."
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={impersonationOnly}
                  onChange={(e) => {
                    setImpersonationOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                Impersonated actions only
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  Scope: <span className="font-medium capitalize text-foreground">{scope}</span> ·{' '}
                  {totalCount} entr{totalCount === 1 ? 'y' : 'ies'} (50/page)
                </span>
                <Button size="sm" variant="outline" onClick={clearFilters}>
                  Clear Filters
                </Button>
              </div>
            </div>
          </Card>

          <DataTable
            columns={columns}
            data={pagedRows}
            rowKey={(r) => String(r.id)}
            isLoading={isCityAdmin ? cityLoading : isLoading && auditLogs.length === 0}
            pagination={{
              page,
              totalPages,
              total: totalCount,
              onPageChange: setPage,
            }}
            emptyTitle="No audit logs found for selected filters"
            emptyDescription="Try widening your date range or clicking Clear Filters."
          />
        </>
      )}

      <AuditDetailModal item={selected} onClose={() => setSelected(null)} />
    </PageContainer>
  );
}
