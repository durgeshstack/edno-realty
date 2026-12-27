'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, RefreshCw, Search, X } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { apiClient } from '@/lib/api-client';

interface SaLeadRow {
  id: number;
  lead_code: string;
  status: string;
  source: string;
  assignment_queue: string;
  duplicate_status: string;
  city: { id: number; name: string };
  customer: { name: string; mobile: string };
  project: { id: number; name: string } | null;
  assigned_to: { id: number; name: string } | null;
  created_at: string;
}

interface SaLeadsResponse {
  data: SaLeadRow[];
  kpis: {
    total: number;
    unassigned: number;
    call_center_queue: number;
    sales_queue: number;
    site_visits: number;
    booked: number;
  };
  pagination: {
    current_page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
}

interface SaLeadDetail {
  id: number;
  lead_code: string;
  status: string;
  source: string;
  assignment_queue: string;
  notes: string | null;
  city_name: string;
  customer: { name: string; mobile: string; email: string | null };
  project_name: string | null;
  assigned_to_name: string;
  created_at: string | null;
  timeline: Array<{ from_status: string | null; to_status: string; notes: string | null; created_at: string | null }>;
  site_visits: Array<{ id: number; site_visit_code: string; scheduled_date: string; scheduled_time: string | null; status: string }>;
  assignments: Array<{ id: number; assignment_type: string; assigned_to_name: string; sla_breached: boolean; created_at: string | null }>;
}

const LEAD_STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'interested', label: 'Interested' },
  { value: 'follow_up', label: 'Follow Up' },
  { value: 'site_visit_scheduled', label: 'Site Visit Scheduled' },
  { value: 'site_visit_completed', label: 'Site Visit Completed' },
  { value: 'booking_completed', label: 'Booking Completed' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'lost', label: 'Lost' },
];

function fmtDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export function SuperAdminLeadsPage(): React.JSX.Element {
  const qc = useQueryClient();
  const [searchInput, setSearchInput] = React.useState('');
  const [search, setSearch] = React.useState('');

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);
  const [cityId, setCityId] = React.useState('all');
  const [queue, setQueue] = React.useState('all');
  const [status, setStatus] = React.useState('all');
  const [source, setSource] = React.useState('all');
  const [page, setPage] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<number | null>(null);
  const [assignEmpId, setAssignEmpId] = React.useState('');
  const [assignQueue, setAssignQueue] = React.useState<'call_center' | 'sales'>('sales');
  const [nextStatus, setNextStatus] = React.useState('');
  const [actionReason, setActionReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const filtersQuery = useQuery({
    queryKey: ['sa-leads', 'filters'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiSuccessResponse<{
            cities: Array<{ id: number; name: string }>;
            sources: Array<{ value: string; label: string }>;
            statuses: Array<{ value: string; label: string }>;
          }>
        >('/super-admin/leads/filters')
      ).data,
  });

  const listQuery = useQuery({
    queryKey: ['sa-leads', 'list', search, cityId, queue, status, source, page],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<SaLeadsResponse>>('/super-admin/leads', {
          params: {
            search: search || undefined,
            city_id: cityId !== 'all' ? Number(cityId) : undefined,
            queue,
            status,
            source,
            page,
            limit: 20,
          },
        })
      ).data,
  });

  const detailQuery = useQuery({
    queryKey: ['sa-leads', 'detail', selectedId],
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<SaLeadDetail>>(`/super-admin/leads/${selectedId}`))
        .data,
    enabled: selectedId !== null,
  });

  const employeesQuery = useQuery({
    queryKey: ['sa-leads', 'employees'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () =>
      (
        await apiClient.get<
          ApiSuccessResponse<{
            employees: Array<{ id: number; employee_code: string; name: string; role_slug: string }>;
          }>
        >('/super-admin/leads/employees')
      ).data,
    enabled: selectedId !== null,
  });

  const rows = listQuery.data?.data ?? [];
  const kpis = listQuery.data?.kpis;
  const pg = listQuery.data?.pagination;
  const detail = detailQuery.data;

  React.useEffect(() => {
    if (detail) {
      setNextStatus(detail.status);
      setAssignQueue(detail.assignment_queue === 'sales' ? 'sales' : 'call_center');
    }
  }, [detail]);

  const handleAssign = async () => {
    if (!selectedId || !assignEmpId) return;
    setBusy(true);
    try {
      await apiClient.patch(`/super-admin/leads/${selectedId}/assign`, {
        assigned_to: Number(assignEmpId),
        queue: assignQueue,
        reason: actionReason.trim() || undefined,
      });
      setAssignEmpId('');
      setActionReason('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['sa-leads', 'list'] }),
        qc.invalidateQueries({ queryKey: ['sa-leads', 'detail', selectedId] }),
      ]);
      feedbackModal.success({ title: 'Lead Assigned', description: 'Lead assignment updated successfully.' });
    } catch {
      feedbackModal.error({ title: 'Assign Failed', description: 'Unable to assign this lead.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusUpdate = async () => {
    if (!selectedId || !nextStatus) return;
    setBusy(true);
    try {
      await apiClient.patch(`/super-admin/leads/${selectedId}/status`, {
        status: nextStatus,
        reason: actionReason.trim() || undefined,
      });
      setActionReason('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['sa-leads', 'list'] }),
        qc.invalidateQueries({ queryKey: ['sa-leads', 'detail', selectedId] }),
      ]);
      feedbackModal.success({ title: 'Status Updated', description: 'Lead status saved successfully.' });
    } catch {
      feedbackModal.error({ title: 'Update Failed', description: 'Unable to update lead status.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageContainer className="w-full min-w-0 max-w-full space-y-6">
      <PageHeader
        title="All Leads"
        description="Platform-wide view of every customer, partner, and campaign lead across all cities."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void listQuery.refetch()}
            className="shrink-0 gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { l: 'Total Leads', v: kpis?.total ?? 0 },
          { l: 'Unassigned', v: kpis?.unassigned ?? 0 },
          { l: 'Call Center Queue', v: kpis?.call_center_queue ?? 0 },
          { l: 'Sales Queue', v: kpis?.sales_queue ?? 0 },
          { l: 'In Site Visit', v: kpis?.site_visits ?? 0 },
          { l: 'Booked', v: kpis?.booked ?? 0 },
        ].map((k) => (
          <Card key={k.l} className="min-w-0 rounded-xl border-border bg-card shadow-card">
            <CardContent className="p-4">
              <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {k.l}
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">{k.v}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="w-full min-w-0 rounded-xl border-border bg-card shadow-card">
        <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search lead code, customer, mobile, project..."
              className="h-9 bg-background pl-9 text-sm"
            />
          </div>
          <div className="w-36">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Cities' },
                ...(filtersQuery.data?.cities ?? []).map((c) => ({
                  value: String(c.id),
                  label: c.name,
                })),
              ]}
              value={cityId}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setCityId(v);
                  setPage(1);
                }
              }}
              searchable
              clearable={false}
              className="h-9 bg-background text-sm"
            />
          </div>
          <div className="w-36">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Queues' },
                { value: 'call_center', label: 'Call Center' },
                { value: 'sales', label: 'Sales' },
              ]}
              value={queue}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setQueue(v);
                  setPage(1);
                }
              }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-sm"
            />
          </div>
          <div className="w-36">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Sources' },
                ...(filtersQuery.data?.sources ?? []),
              ]}
              value={source}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setSource(v);
                  setPage(1);
                }
              }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-sm"
            />
          </div>
          <div className="w-36">
            <StaticDropdown
              options={[
                { value: 'all', label: 'All Statuses' },
                ...(filtersQuery.data?.statuses ?? []),
              ]}
              value={status}
              onChange={(v) => {
                if (typeof v === 'string') {
                  setStatus(v);
                  setPage(1);
                }
              }}
              searchable={false}
              clearable={false}
              className="h-9 bg-background text-sm"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="w-full min-w-0 overflow-hidden rounded-xl border-border bg-card shadow-card">
        <CardContent className="p-0">
          {listQuery.isLoading ? (
            <div className="p-6"><LoadingState label="Loading all leads..." /></div>
          ) : listQuery.isError ? (
            <div className="p-6"><ErrorState onRetry={() => void listQuery.refetch()} /></div>
          ) : rows.length === 0 ? (
            <div className="p-8"><EmptyState title="No leads found" /></div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase text-muted-foreground">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3">Lead</th>
                    <th className="whitespace-nowrap px-4 py-3">City</th>
                    <th className="whitespace-nowrap px-4 py-3">Customer</th>
                    <th className="whitespace-nowrap px-4 py-3">Project</th>
                    <th className="whitespace-nowrap px-4 py-3">Source</th>
                    <th className="whitespace-nowrap px-4 py-3">Queue</th>
                    <th className="whitespace-nowrap px-4 py-3">Assigned To</th>
                    <th className="whitespace-nowrap px-4 py-3">Status</th>
                    <th className="whitespace-nowrap px-4 py-3">Created</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className="cursor-pointer hover:bg-portal-surface-low/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-primary">
                        <span className="hover:underline">
                          {r.lead_code || `#${r.id}`}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium">{r.city.name}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {r.customer.name}
                        <p className="font-mono text-[11px] text-muted-foreground">{r.customer.mobile}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{r.project?.name ?? '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 capitalize">{r.source.replace(/_/g, ' ')}</td>
                      <td className="whitespace-nowrap px-4 py-3 capitalize">{r.assignment_queue.replace(/_/g, ' ')}</td>
                      <td className="whitespace-nowrap px-4 py-3">{r.assigned_to?.name ?? 'Unassigned'}</td>
                      <td className="whitespace-nowrap px-4 py-3 capitalize">{r.status.replace(/_/g, ' ')}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-muted-foreground">{fmtDateTime(r.created_at)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                          Manage
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pg && pg.total > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>Page {pg.current_page} of {pg.total_pages} ({pg.total})</span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-8 text-xs">
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={page >= pg.total_pages} onClick={() => setPage((p) => p + 1)} className="h-8 text-xs">
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {selectedId !== null ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={() => setSelectedId(null)}>
          <div className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-card p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <h3 className="text-base font-bold text-foreground">{detail ? `Lead Details · ${detail.lead_code}` : 'Loading lead…'}</h3>
                {detail ? <p className="text-xs text-muted-foreground">{detail.city_name} · {detail.project_name ?? 'No project'}</p> : null}
              </div>
              <Button type="button" variant="ghost" size="icon" onClick={() => setSelectedId(null)}><X className="h-4 w-4" /></Button>
            </div>

            {detailQuery.isLoading ? (
              <div className="py-10"><LoadingState label="Loading lead details..." /></div>
            ) : detail ? (
              <div className="mt-4 space-y-5 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-border bg-background p-3"><p className="text-muted-foreground">Customer</p><p className="mt-1 font-semibold">{detail.customer.name}</p><p className="font-mono text-muted-foreground">{detail.customer.mobile}</p></div>
                  <div className="rounded-lg border border-border bg-background p-3"><p className="text-muted-foreground">Assigned To</p><p className="mt-1 font-semibold">{detail.assigned_to_name}</p><p className="capitalize text-muted-foreground">Queue: {detail.assignment_queue.replace(/_/g, ' ')}</p></div>
                </div>

                {/* Action Controls */}
                <div className="space-y-3 rounded-xl border border-border bg-background p-4">
                  <p className="font-bold text-foreground">Assign / Update Status</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <StaticDropdown
                      options={(employeesQuery.data?.employees ?? []).map((e) => ({
                        value: String(e.id),
                        label: `${e.name} (${e.role_slug.replace(/_/g, ' ')})`,
                      }))}
                      value={assignEmpId}
                      onChange={(v) => { if (typeof v === 'string') setAssignEmpId(v); }}
                      placeholder="Select Employee"
                      searchable
                      clearable
                      className="h-9 bg-card text-xs"
                    />
                    <StaticDropdown
                      options={[
                        { value: 'call_center', label: 'Call Center Queue' },
                        { value: 'sales', label: 'Sales Queue' },
                      ]}
                      value={assignQueue}
                      onChange={(v) => { if (v === 'call_center' || v === 'sales') setAssignQueue(v); }}
                      searchable={false}
                      clearable={false}
                      className="h-9 bg-card text-xs"
                    />
                  </div>
                  <Input
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Reason / note (optional)"
                    className="h-9 bg-card text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" disabled={busy || !assignEmpId} onClick={() => void handleAssign()} className="h-8 text-xs">
                      Assign / Transfer Lead
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <div className="min-w-[180px] flex-1">
                      <StaticDropdown
                        options={LEAD_STATUS_OPTIONS}
                        value={nextStatus}
                        onChange={(v) => { if (typeof v === 'string') setNextStatus(v); }}
                        searchable={false}
                        clearable={false}
                        className="h-8 bg-card text-xs"
                      />
                    </div>
                    <Button type="button" variant="outline" size="sm" disabled={busy || !nextStatus} onClick={() => void handleStatusUpdate()} className="h-8 text-xs">
                      Update Status
                    </Button>
                  </div>
                </div>

                <div>
                  <p className="mb-2 font-bold text-foreground">Site Visits ({detail.site_visits.length})</p>
                  {detail.site_visits.length === 0 ? <p className="text-muted-foreground">No site visits.</p> : (
                    <div className="space-y-2">{detail.site_visits.map((v) => (
                      <div key={v.id} className="flex justify-between rounded-lg border border-border bg-background p-2.5"><span className="font-mono font-semibold text-primary">{v.site_visit_code || `#${v.id}`}</span><span>{v.scheduled_date} {v.scheduled_time ?? ''} · <span className="capitalize">{v.status}</span></span></div>
                    ))}</div>
                  )}
                </div>

                <div>
                  <p className="mb-2 font-bold text-foreground">Status History ({detail.timeline.length})</p>
                  {detail.timeline.length === 0 ? <p className="text-muted-foreground">No status changes yet.</p> : (
                    <div className="space-y-2">{detail.timeline.map((t, i) => (
                      <div key={i} className="rounded-lg border border-border bg-background p-2.5"><p className="font-semibold capitalize">{t.from_status ?? 'new'} → {t.to_status.replace(/_/g, ' ')}</p><p className="text-muted-foreground">{t.notes ?? '—'} · {fmtDateTime(t.created_at)}</p></div>
                    ))}</div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </PageContainer>
  );
}
