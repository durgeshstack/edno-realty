'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  builderSecurityApi,
  type BuilderLoginHistoryItem,
} from '../api/builder-security-api';

export function BuilderLoginHistoryPage(): React.JSX.Element {
  const [status, setStatus] = React.useState('all');
  const [page, setPage] = React.useState(1);
  const [rows, setRows] = React.useState<BuilderLoginHistoryItem[]>([]);
  const [totalPages, setTotalPages] = React.useState(1);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    setLoading(true);
    builderSecurityApi
      .listLoginHistory({ status, page, limit: 20 })
      .then((res) => {
        setRows(res.data);
        setTotalPages(res.pagination.total_pages);
      })
      .finally(() => setLoading(false));
  }, [page, status]);

  return (
    <PageContainer className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/builder/security"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Security
        </Link>
        <PageHeader title="Login History" description="Recent sign-in attempts on your builder account." />
      </div>

      <div className="w-48">
        <StaticDropdown<string>
          options={[
            { value: 'all', label: 'All Attempts' },
            { value: 'success', label: 'Successful' },
            { value: 'failed', label: 'Failed' },
          ]}
          value={status}
          onChange={(val) => {
            setStatus(typeof val === 'string' ? val : 'all');
            setPage(1);
          }}
        />
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading history...</Card>
      ) : rows.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">No login events found.</Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="p-3">Status</th>
                <th className="p-3">IP Address</th>
                <th className="p-3">Device</th>
                <th className="p-3">Reason</th>
                <th className="p-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-3">
                    <span
                      className={cn(
                        'font-medium capitalize',
                        r.status === 'success' ? 'text-emerald-600' : 'text-destructive',
                      )}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="p-3 font-mono">{r.ip_address}</td>
                  <td className="p-3 capitalize">{r.device_type}</td>
                  <td className="p-3 text-muted-foreground">{r.failure_reason || '—'}</td>
                  <td className="p-3 text-muted-foreground">
                    {r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {totalPages > 1 ? (
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      ) : null}
    </PageContainer>
  );
}
