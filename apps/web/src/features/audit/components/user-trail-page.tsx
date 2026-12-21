'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AUDIT_DEFAULT_PAGE_SIZE } from '@real-estate/shared';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { decodeRouteId } from '@/lib/url-id';
import { formatAuditIST } from '../lib/audit-export';
import { useAuditStore } from '../stores/audit-store';
import type { AuditLogItem } from '../types';
import { AuditDetailModal } from './audit-detail-modal';

export function UserTrailPage({
  userType,
  encodedUserId,
}: {
  userType: string;
  encodedUserId: string;
}): React.JSX.Element {
  const auditLogs = useAuditStore((s) => s.auditLogs);
  const isLoading = useAuditStore((s) => s.isLoading);
  const loadAudit = useAuditStore((s) => s.loadAudit);
  const [page, setPage] = React.useState(1);
  const [selected, setSelected] = React.useState<AuditLogItem | null>(null);

  React.useEffect(() => {
    void loadAudit(true);
  }, [loadAudit]);

  const userId = decodeRouteId(encodedUserId);

  const entries = React.useMemo(() => {
    if (!userId) return [];
    return auditLogs
      .filter((r) => r.user_type === userType && r.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [auditLogs, userType, userId]);

  const userName = entries[0]?.user_name ?? `${userType} #${userId ?? '?'}`;
  const totalPages = Math.max(1, Math.ceil(entries.length / AUDIT_DEFAULT_PAGE_SIZE));
  const paged = entries.slice(
    (page - 1) * AUDIT_DEFAULT_PAGE_SIZE,
    page * AUDIT_DEFAULT_PAGE_SIZE,
  );

  const columns: DataTableColumn<AuditLogItem>[] = [
    {
      key: 'date',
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
      key: 'entity',
      header: 'Entity',
      cell: (row) => (
        <span className="text-sm font-medium text-foreground">
          {row.entity_label} ({row.entity_type})
        </span>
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
      header: 'IP',
      cell: (row) => <span className="font-mono text-xs text-muted-foreground">{row.ip_address}</span>,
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
        title={`User Trail · ${userName}`}
        description={`Paginated actions performed by ${userName} (${entries.length} total)`}
      />

      <DataTable
        columns={columns}
        data={paged}
        rowKey={(r) => String(r.id)}
        isLoading={isLoading && auditLogs.length === 0}
        pagination={{ page, totalPages, total: entries.length, onPageChange: setPage }}
        emptyTitle="No actions found for this user"
      />

      <AuditDetailModal item={selected} onClose={() => setSelected(null)} />
    </PageContainer>
  );
}
