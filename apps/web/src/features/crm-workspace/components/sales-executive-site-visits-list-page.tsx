'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Building2,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutDashboard,
  List,
  ListFilter,
  Loader2,
  Phone,
  Plus,
  RefreshCw,
  Search,
  User,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { EmptyState, ErrorState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { cn } from '@/lib/utils';
import {
  downloadSeSiteVisitsExcel,
  fetchSeSiteVisitCalendar,
  fetchSeSiteVisitFilters,
  fetchSeSiteVisits,
  type SeSvQueryParams,
} from '../api/sales-executive-site-visits.api';
import { CrmShell, type CrmNavItem } from './crm-shell';
import { SeCallModal, type SeModalLeadTarget } from './se-lead-modals';
import {
  SeSvCancelModal,
  SeSvCompleteModal,
  SeSvRescheduleModal,
  SeSvScheduleModal,
  type SeSvModalTarget,
} from './se-site-visit-modals';

const ALLOWED_ROLES = ['sales_executive'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/sales' },
  { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/sales-executive/leads' },
  { id: 'site-visits', label: 'Site Visits', icon: CalendarCheck, href: '/crm/sales-executive/site-visits' },
  { id: 'bookings', label: 'Bookings', icon: Building2, href: '/crm/sales-executive/bookings' },
  { id: 'activity', label: 'Activity Feed', icon: Activity, href: '/crm/sales-executive/activity' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/sales-executive/account' },
];

const DOT_COLORS: Record<string, string> = {
  scheduled: 'bg-gold-bronze',
  completed: 'bg-emerald-verified',
  cancelled: 'bg-muted-foreground',
  no_show: 'bg-destructive',
};

function MonthCalendar({
  month,
  onChangeMonth,
  onPickEmptyDay,
}: {
  month: string;
  onChangeMonth: (m: string) => void;
  onPickEmptyDay: (dateStr: string) => void;
}) {
  const calQuery = useQuery({
    queryKey: ['se-sv', 'calendar', month],
    queryFn: () => fetchSeSiteVisitCalendar(month),
  });

  const [yr, mo] = month.split('-').map(Number) as [number, number];
  const firstDow = new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
  const byDate = new Map((calQuery.data?.days ?? []).map((d) => [d.date, d.site_visits]));

  const shiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(yr, mo - 1 + delta, 1));
    onChangeMonth(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`);
  };

  return (
    <Card className="border-border bg-card shadow-card">
      <CardContent className="space-y-4 p-4">
        <div className="flex items-center justify-between">
          <Button type="button" variant="outline" size="sm" onClick={() => shiftMonth(-1)} className="h-8 gap-1 text-xs">
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </Button>
          <h2 className="font-mono text-sm font-bold text-foreground">{month}</h2>
          <Button type="button" variant="outline" size="sm" onClick={() => shiftMonth(1)} className="h-8 gap-1 text-xs">
            Next <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase text-muted-foreground">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (<div key={d} className="py-1">{d}</div>))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstDow }).map((_, i) => (<div key={`empty-${i}`} className="min-h-[82px] rounded-lg bg-portal-surface-low/30" />))}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const day = idx + 1;
            const dateStr = `${month}-${String(day).padStart(2, '0')}`;
            const items = byDate.get(dateStr) ?? [];
            return (
              <div
                key={dateStr}
                onClick={() => { if (items.length === 0) onPickEmptyDay(dateStr); }}
                className={cn(
                  'min-h-[82px] rounded-lg border border-border bg-background p-1.5 text-[11px] transition-colors',
                  items.length === 0 && 'cursor-pointer hover:border-gold',
                )}
              >
                <p className="font-mono font-bold text-muted-foreground">{day}</p>
                <div className="mt-1 space-y-1">
                  {items.slice(0, 3).map((sv) => (
                    <Link
                      key={sv.id}
                      href={`/crm/sales-executive/site-visits/${sv.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 truncate rounded bg-portal-surface-low px-1 py-0.5 text-[10px] font-medium hover:bg-gold-tint"
                    >
                      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_COLORS[sv.status] ?? 'bg-gold-bronze')} />
                      <span className="truncate">{sv.scheduled_time ?? ''} {sv.customer_name}</span>
                    </Link>
                  ))}
                  {items.length > 3 ? <p className="text-[10px] text-muted-foreground">+{items.length - 3} more</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

export function SalesExecutiveSiteVisitsListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [view, setView] = React.useState<'list' | 'calendar'>(searchParams.get('view') === 'calendar' ? 'calendar' : 'list');
  const [month, setMonth] = React.useState(new Date().toISOString().slice(0, 7));
  const [preset, setPreset] = React.useState(searchParams.get('preset') ?? 'all');
  const [searchInput, setSearchInput] = React.useState(searchParams.get('search') ?? '');
  const [search, setSearch] = React.useState(searchParams.get('search') ?? '');
  const [status, setStatus] = React.useState(searchParams.get('status') ?? 'all');
  const [projectId, setProjectId] = React.useState(searchParams.get('project_id') ?? 'all');
  const [rescheduleCount, setRescheduleCount] = React.useState(searchParams.get('reschedule_count') ?? 'all');
  const [dateFrom, setDateFrom] = React.useState(searchParams.get('from') ?? '');
  const [dateTo, setDateTo] = React.useState(searchParams.get('to') ?? '');
  const [page, setPage] = React.useState(Number(searchParams.get('page') ?? '1') || 1);
  const [exporting, setExporting] = React.useState(false);

  const [schedOpen, setSchedOpen] = React.useState(false);
  const [schedDate, setSchedDate] = React.useState<string | undefined>(undefined);
  const [completeTarget, setCompleteTarget] = React.useState<SeSvModalTarget | null>(null);
  const [reschTarget, setReschTarget] = React.useState<SeSvModalTarget | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<SeSvModalTarget | null>(null);
  const [callTarget, setCallTarget] = React.useState<SeModalLeadTarget | null>(null);

  React.useEffect(() => {
    const t = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const params: SeSvQueryParams = React.useMemo(() => ({
    search: search || undefined,
    status: status !== 'all' ? status : undefined,
    preset: preset !== 'all' ? preset : undefined,
    project_id: projectId !== 'all' ? Number(projectId) : undefined,
    reschedule_count: rescheduleCount !== 'all' ? rescheduleCount : undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    page,
    limit: 20,
    sort_by: preset === 'today' || preset === 'upcoming_7_days' ? 'scheduled_date' : 'created_at',
    sort_order: preset === 'upcoming_7_days' ? 'asc' : 'desc',
  }), [search, status, preset, projectId, rescheduleCount, dateFrom, dateTo, page]);

  React.useEffect(() => {
    const next = new URLSearchParams();
    if (view === 'calendar') next.set('view', 'calendar');
    if (preset !== 'all') next.set('preset', preset);
    if (search) next.set('search', search);
    if (status !== 'all') next.set('status', status);
    if (projectId !== 'all') next.set('project_id', projectId);
    if (rescheduleCount !== 'all') next.set('reschedule_count', rescheduleCount);
    if (dateFrom) next.set('from', dateFrom);
    if (dateTo) next.set('to', dateTo);
    if (page > 1) next.set('page', String(page));
    router.replace(`${pathname}${next.toString() ? `?${next.toString()}` : ''}`, { scroll: false });
  }, [view, preset, search, status, projectId, rescheduleCount, dateFrom, dateTo, page, pathname, router]);

  const filtersQuery = useQuery({ queryKey: ['se-sv', 'filters'], queryFn: fetchSeSiteVisitFilters, staleTime: 5 * 60 * 1000 });
  const listQuery = useQuery({ queryKey: ['se-sv', 'list', params], queryFn: () => fetchSeSiteVisits(params), staleTime: 20 * 1000 });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['se-sv'] }),
      queryClient.invalidateQueries({ queryKey: ['se-leads'] }),
      queryClient.invalidateQueries({ queryKey: ['se-dash'] }),
    ]);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const f = await downloadSeSiteVisitsExcel(params);
      feedbackModal.success({ title: 'Export Complete', description: `Downloaded ${f}.` });
    } catch {
      feedbackModal.error({ title: 'Export Failed', description: 'Unable to export site visits.', referenceCode: 'ERR_SE_SV_EXPORT' });
    } finally { setExporting(false); }
  };

  const fo = filtersQuery.data;
  const kpis = listQuery.data?.kpis;
  const pagination = listQuery.data?.pagination;
  const rows = listQuery.data?.data ?? [];

  return (
    <CrmShell
      workspaceTag="Sales"
      roleLabel="Sales Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="site-visits"
      headerTitle="My Site Visits"
      headerBadge={pagination ? <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">{pagination.total} visits</span> : null}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => { setSchedDate(undefined); setSchedOpen(true); }} className="h-9 gap-1.5 text-xs font-semibold">
            <Plus className="h-3.5 w-3.5" /> Schedule Visit
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleExport()} disabled={exporting || (pagination?.total ?? 0) === 0} className="h-9 gap-1.5 bg-card text-xs font-semibold">
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} Export Excel
          </Button>
        </div>
      }
    >
      {() => (
        <div className="space-y-5">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'today', label: `Today (${kpis?.today_count ?? 0})` },
                { id: 'upcoming_7_days', label: `Upcoming 7 Days (${kpis?.upcoming_7_days_count ?? 0})` },
                { id: 'all', label: 'All' },
                { id: 'completed', label: `Completed (${kpis?.completed ?? 0})` },
                { id: 'cancelled', label: `Cancelled (${kpis?.cancelled ?? 0})` },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => { setPreset(p.id); setPage(1); }}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
                    preset === p.id ? 'border-gold bg-gold-tint text-gold-tint-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center rounded-lg border border-border bg-card p-0.5">
              <button type="button" onClick={() => setView('list')} className={cn('inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold', view === 'list' ? 'bg-gold-tint text-gold-tint-foreground' : 'text-muted-foreground')}>
                <List className="h-3.5 w-3.5" /> List
              </button>
              <button type="button" onClick={() => setView('calendar')} className={cn('inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold', view === 'calendar' ? 'bg-gold-tint text-gold-tint-foreground' : 'text-muted-foreground')}>
                <Calendar className="h-3.5 w-3.5" /> Calendar
              </button>
            </div>
          </div>

          {/* 6 KPI Mini Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total', value: kpis?.total ?? 0, tone: 'text-foreground' },
              { label: 'Scheduled', value: kpis?.scheduled ?? 0, tone: 'text-gold-bronze' },
              { label: 'Completed', value: kpis?.completed ?? 0, tone: 'text-emerald-verified' },
              { label: 'Cancelled', value: kpis?.cancelled ?? 0, tone: 'text-muted-foreground' },
              { label: 'No-show', value: kpis?.no_show ?? 0, tone: 'text-destructive' },
              { label: 'Rescheduled', value: kpis?.rescheduled ?? 0, tone: 'text-gold-bronze' },
            ].map((k) => (
              <Card key={k.label} className="border-border bg-card shadow-card">
                <CardContent className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{k.label}</p>
                  <p className={cn('mt-1.5 text-2xl font-bold tabular-nums', k.tone)}>{listQuery.isLoading ? '—' : k.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {view === 'calendar' ? (
            <MonthCalendar
              month={month}
              onChangeMonth={setMonth}
              onPickEmptyDay={(d) => { setSchedDate(d); setSchedOpen(true); }}
            />
          ) : (
            <>
              <Card className="border-border bg-card shadow-card">
                <CardContent className="flex flex-wrap items-center gap-2.5 p-4">
                  <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search visit code, lead, customer, project..." className="h-9 bg-background pl-8 text-xs" />
                  </div>
                  <div className="w-36"><StaticDropdown options={[{ value: 'all', label: 'All Status' }, ...(fo?.statuses ?? [])]} value={status} onChange={(v) => { if (typeof v === 'string') { setStatus(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
                  <div className="w-44"><StaticDropdown options={[{ value: 'all', label: 'All Projects' }, ...(fo?.projects ?? []).map((p) => ({ value: String(p.id), label: p.name }))]} value={projectId} onChange={(v) => { if (typeof v === 'string') { setProjectId(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
                  <div className="w-40"><StaticDropdown options={[{ value: 'all', label: 'Reschedules: All' }, ...(fo?.reschedule_options ?? [])]} value={rescheduleCount} onChange={(v) => { if (typeof v === 'string') { setRescheduleCount(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
                  <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="h-9 w-36 bg-background text-xs" />
                  <Input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="h-9 w-36 bg-background text-xs" />
                  <Button type="button" variant="ghost" size="sm" onClick={() => { setSearchInput(''); setSearch(''); setStatus('all'); setPreset('all'); setProjectId('all'); setRescheduleCount('all'); setDateFrom(''); setDateTo(''); setPage(1); }} className="h-9 text-xs">Clear</Button>
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-card">
                <CardContent className="p-0">
                  {listQuery.isLoading ? (
                    <div className="space-y-3 p-6">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="h-10 animate-pulse rounded bg-portal-surface-low" />))}</div>
                  ) : listQuery.isError ? (
                    <div className="p-6"><ErrorState title="Unable to load site visits" description="Please try again." onRetry={() => void listQuery.refetch()} /></div>
                  ) : rows.length === 0 ? (
                    <div className="p-8"><EmptyState title="No site visits scheduled yet" description="Schedule your first site visit or adjust filters." /></div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[820px] text-left text-xs">
                        <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          <tr>
                            <th className="px-4 py-3">Code</th>
                            <th className="px-4 py-3">Customer / Lead</th>
                            <th className="px-4 py-3">Project</th>
                            <th className="px-4 py-3">Date / Time</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Resch.</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {rows.map((sv) => {
                            const modalObj: SeSvModalTarget = { id: sv.id, site_visit_code: sv.site_visit_code, customer_name: sv.customer.name, project_name: sv.project.name, scheduled_date: sv.scheduled_date, scheduled_time: sv.scheduled_time, reschedule_count: sv.reschedule_count };
                            return (
                              <tr key={sv.id} onClick={() => router.push(`/crm/sales-executive/site-visits/${sv.id}`)} className="cursor-pointer transition-colors hover:bg-portal-surface-low/50">
                                <td className="px-4 py-3 font-mono font-bold text-gold-bronze">{sv.site_visit_code}</td>
                                <td className="px-4 py-3"><p className="font-semibold text-foreground">{sv.customer.name}</p><p className="font-mono text-[11px] text-muted-foreground">{sv.lead.lead_code} · {sv.customer.mobile}</p></td>
                                <td className="px-4 py-3">{sv.project.name}</td>
                                <td className="px-4 py-3 font-mono">{sv.scheduled_date} {sv.scheduled_time ?? ''}</td>
                                <td className="px-4 py-3"><span className="rounded-full bg-portal-surface-low px-2 py-0.5 text-[11px] font-semibold">{sv.status_display}</span></td>
                                <td className="px-4 py-3 font-mono">{sv.reschedule_count}</td>
                                <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                  <div className="inline-flex items-center gap-1">
                                    {sv.actions_available.can_call ? <Button type="button" variant="outline" size="sm" className="h-7 px-2" title="Call" onClick={() => setCallTarget({ id: sv.lead.id, lead_code: sv.lead.lead_code, customer_name: sv.customer.name, customer_mobile: sv.customer.mobile, project_id: sv.project.id, project_name: sv.project.name, current_status: sv.lead.status })}><Phone className="h-3.5 w-3.5" /></Button> : null}
                                    {sv.actions_available.can_mark_complete ? <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-emerald-verified" title="Mark Complete" onClick={() => setCompleteTarget(modalObj)}><CheckCircle2 className="h-3.5 w-3.5" /></Button> : null}
                                    {sv.actions_available.can_reschedule ? <Button type="button" variant="outline" size="sm" className="h-7 px-2" title="Reschedule" onClick={() => setReschTarget(modalObj)}><RefreshCw className="h-3.5 w-3.5" /></Button> : null}
                                    {sv.actions_available.can_cancel ? <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-destructive" title="Cancel" onClick={() => setCancelTarget(modalObj)}><XCircle className="h-3.5 w-3.5" /></Button> : null}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {pagination && pagination.total > 0 ? (
                    <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                      <span>Page <strong className="text-foreground">{pagination.current_page}</strong> of <strong className="text-foreground">{pagination.total_pages}</strong> ({pagination.total} total)</span>
                      <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-8 gap-1 text-xs"><ChevronLeft className="h-3.5 w-3.5" /> Prev</Button>
                        <Button type="button" variant="outline" size="sm" disabled={page >= pagination.total_pages} onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))} className="h-8 gap-1 text-xs">Next <ChevronRight className="h-3.5 w-3.5" /></Button>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </>
          )}

          <SeSvScheduleModal open={schedOpen} defaultDate={schedDate} onClose={() => setSchedOpen(false)} onSuccess={invalidateAll} />
          <SeSvCompleteModal visit={completeTarget} onClose={() => setCompleteTarget(null)} onSuccess={invalidateAll} />
          <SeSvRescheduleModal visit={reschTarget} onClose={() => setReschTarget(null)} onSuccess={invalidateAll} />
          <SeSvCancelModal visit={cancelTarget} onClose={() => setCancelTarget(null)} onSuccess={invalidateAll} />
          <SeCallModal lead={callTarget} onClose={() => setCallTarget(null)} onSuccess={invalidateAll} />
        </div>
      )}
    </CrmShell>
  );
}
