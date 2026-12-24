'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { DataTable, type DataTableColumn } from '@/components/data-table/data-table';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  partnerSecurityApi,
  type PartnerLoginHistoryItem,
} from '../api/partner-security-api';

export function PartnerLoginHistoryPage(): React.JSX.Element {
  const [rows, setRows] = React.useState<PartnerLoginHistoryItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [page, setPage] = React.useState(1);
  const [status, setStatus] = React.useState('all');
  const [ipAddress, setIpAddress] = React.useState('');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [loading, setLoading] = React.useState(true);

  const loadHistory = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await partnerSecurityApi.listLoginHistory({
        status: status !== 'all' ? status : undefined,
        ip_address: ipAddress.trim() || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        limit: 20,
      });
      setRows(res.data);
      setTotal(res.pagination.total);
      setTotalPages(res.pagination.total_pages);
    } catch {
      // keep state
    } finally {
      setLoading(false);
    }
  }, [status, ipAddress, dateFrom, dateTo, page]);

  React.useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const columns: DataTableColumn<PartnerLoginHistoryItem>[] = [
    {
      key: 'created_at',
      header: 'Date / Time',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {new Date(row.created_at).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <span
          className={cn(
            'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium',
            row.status === 'success'
              ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'border-destructive/20 bg-destructive/10 text-destructive',
          )}
        >
          {row.status === 'success' ? 'Success' : 'Failed'}
        </span>
      ),
    },
    {
      key: 'ip',
      header: 'IP Address',
      cell: (row) => <span className="font-mono text-xs">{row.ip_address}</span>,
    },
    {
      key: 'reason',
      header: 'Failure Reason',
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.failure_reason ? row.failure_reason.replace(/_/g, ' ') : '—'}
        </span>
      ),
    },
  ];

  return (
    <PageContainer className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/partner/security">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Security
          </Link>
        </Button>
      </div>

      <PageHeader
        title="Login History"
        description="Complete record of sign-in attempts for your partner account."
      />

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Status</Label>
            <StaticDropdown
              options={[
                { value: 'all', label: 'All' },
                { value: 'success', label: 'Success' },
                { value: 'failed', label: 'Failed' },
              ]}
              value={status}
              onChange={(val) => {
                setStatus(String(val || 'all'));
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>IP Address</Label>
            <Input
              value={ipAddress}
              onChange={(e) => {
                setIpAddress(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by IP..."
            />
          </div>
          <div className="space-y-1.5">
            <Label>From</Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>To</Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
      </Card>

      <DataTable
        columns={columns}
        data={rows}
        isLoading={loading}
        rowKey={(row) => row.id}
        emptyTitle="No login attempts recorded yet"
        pagination={{
          page,
          totalPages,
          total,
          onPageChange: setPage,
        }}
      />
    </PageContainer>
  );
}
