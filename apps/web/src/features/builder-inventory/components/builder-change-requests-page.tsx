'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Ban, Search } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { DateRangePicker } from '@/components/common/date-range-picker';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn, formatProjectName } from '@/lib/utils';
import {
  builderInventoryApi,
  type BuilderInventoryFiltersResponse,
  type ChangeRequestStatus,
  type UnitChangeRequestItem,
} from '../api/builder-inventory-api';

const STATUS_BADGE: Record<ChangeRequestStatus, string> = {
  pending: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  verified: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  rejected: 'border-destructive/30 bg-destructive/10 text-destructive',
  superseded: 'border-border bg-muted text-muted-foreground',
  cancelled: 'border-border bg-muted text-muted-foreground',
};

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function summarizeValues(r: UnitChangeRequestItem): string {
  if (r.change_type === 'price') {
    const oldP = Number((r.old_value as { price?: number } | null)?.price ?? 0);
    const newP = Number((r.new_value as { price?: number } | null)?.price ?? 0);
    return `${formatInr(oldP)} → ${formatInr(newP)}`;
  }
  if (r.change_type === 'status') {
    const oldS = String((r.old_value as { status?: string } | null)?.status ?? '—');
    const newS = String((r.new_value as { status?: string } | null)?.status ?? '—');
    return `${oldS.replace('_', ' ')} → ${newS.replace('_', ' ')}`;
  }
  if (r.change_type === 'new_unit') {
    const p = Number((r.new_value as { price?: number } | null)?.price ?? 0);
    return `— → ${formatInr(p)}`;
  }
  return 'Unit Removal';
}

export function BuilderChangeRequestsPage(): React.JSX.Element {
  const [projectId, setProjectId] = React.useState('all');
  const [changeType, setChangeType] = React.useState('all');
  const [status, setStatus] = React.useState('all');
  const [search, setSearch] = React.useState('');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [page, setPage] = React.useState(1);

  const [items, setItems] = React.useState<UnitChangeRequestItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [filtersData, setFiltersData] = React.useState<BuilderInventoryFiltersResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [listRes, filtersRes] = await Promise.all([
        builderInventoryApi.listChangeRequests({
          project_id: projectId,
          change_type: changeType,
          status,
          search,
          from: from || undefined,
          to: to || undefined,
          page,
          limit: 20,
        }),
        builderInventoryApi.getFilters(),
      ]);
      setItems(listRes.change_requests);
      setTotal(listRes.pagination.total);
      setTotalPages(listRes.pagination.total_pages);
      setFiltersData(filtersRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load change requests.');
    } finally {
      setLoading(false);
    }
  }, [changeType, from, page, projectId, search, status, to]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const projectOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: 'all', label: 'All Projects' },
      ...(filtersData?.projects.map((p) => ({ value: String(p.id), label: p.name })) ?? []),
    ],
    [filtersData],
  );

  const typeOptions = React.useMemo<DropdownOption<string>[]>(
    () => [{ value: 'all', label: 'All Types' }, ...(filtersData?.change_types ?? [])],
    [filtersData],
  );

  const statusOptions = React.useMemo<DropdownOption<string>[]>(
    () => [{ value: 'all', label: 'All Statuses' }, ...(filtersData?.change_statuses ?? [])],
    [filtersData],
  );

  const handleCancel = async (id: number) => {
    setErrorMsg(null);
    try {
      const res = await builderInventoryApi.cancelChangeRequest(id);
      setToastMsg(res.message);
      showFeedbackFromNotice(res.message);
      setTimeout(() => setToastMsg(null), 4000);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to cancel change request.');
    }
  };

  return (
    <PageContainer className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/builder/inventory"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Inventory
        </Link>
        <PageHeader
          title="Inventory Change Requests"
          description="Track pending, verified, rejected, superseded, and cancelled inventory proposals."
        />
      </div>

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      {errorMsg ? (
        <Card className="border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errorMsg}
        </Card>
      ) : null}

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Unit # or project..."
              className="pl-9"
            />
          </div>
          <StaticDropdown<string>
            options={projectOptions}
            value={projectId}
            onChange={(val) => {
              setProjectId(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
          <StaticDropdown<string>
            options={typeOptions}
            value={changeType}
            onChange={(val) => {
              setChangeType(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
          <StaticDropdown<string>
            options={statusOptions}
            value={status}
            onChange={(val) => {
              setStatus(typeof val === 'string' ? val : 'all');
              setPage(1);
            }}
          />
          <DateRangePicker
            from={from}
            to={to}
            onChange={(range) => {
              setFrom(range.from);
              setTo(range.to);
              setPage(1);
            }}
          />
        </div>
      </Card>

      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading change requests...</Card>
      ) : items.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">No change requests yet.</Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="p-3">Unit</th>
                <th className="p-3">Project</th>
                <th className="p-3">Change</th>
                <th className="p-3">Old → New</th>
                <th className="p-3">Status</th>
                <th className="p-3">Submitted</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((r) => (
                <React.Fragment key={r.id}>
                  <tr>
                    <td className="p-3 font-mono font-semibold">{r.unit_number}</td>
                    <td className="p-3">{r.project_name ? formatProjectName(r.project_name) : '—'}</td>
                    <td className="p-3 capitalize">{r.change_type.replace('_', ' ')}</td>
                    <td className="p-3 font-medium tabular-nums">{summarizeValues(r)}</td>
                    <td className="p-3">
                      <span
                        className={cn(
                          'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize',
                          STATUS_BADGE[r.status],
                        )}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="p-3 text-muted-foreground">
                      {new Date(r.submitted_at).toLocaleDateString('en-IN')}
                    </td>
                    <td className="p-3 text-right">
                      {r.status === 'pending' ? (
                        <Button variant="outline" size="sm" onClick={() => void handleCancel(r.id)}>
                          <Ban className="mr-1 h-3 w-3" /> Cancel
                        </Button>
                      ) : r.unit_id ? (
                        <Button variant="ghost" size="sm" asChild>
                          <Link href={`/builder/inventory/units/${r.unit_id}`}>View Unit</Link>
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                  {r.status === 'rejected' && r.rejection_reason ? (
                    <tr className="bg-destructive/5">
                      <td colSpan={7} className="px-3 py-2 text-xs text-destructive">
                        <strong>Rejection Reason:</strong> {r.rejection_reason}
                      </td>
                    </tr>
                  ) : null}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Page {page} of {totalPages} ({total} requests)
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </PageContainer>
  );
}
