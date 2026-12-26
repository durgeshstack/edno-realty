'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Building2,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  LayoutDashboard,
  ListFilter,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  Tag,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { EmptyState, ErrorState } from '@/components/common/states';
import { feedbackModal } from '@/components/common/feedback-modal';
import { cn } from '@/lib/utils';
import {
  downloadSeLeadsExcel,
  fetchSeLeadFilters,
  fetchSeLeads,
  type SeLeadsQueryParams,
} from '../api/sales-executive-leads.api';
import { formatRelativeTime } from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';
import {
  SeCallModal,
  SeCreateBookingModal,
  SeScheduleSiteVisitModal,
  SeStatusModal,
  type SeModalLeadTarget,
} from './se-lead-modals';

const ALLOWED_ROLES = ['sales_executive'] as const;

const NAV_ITEMS: CrmNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '/crm/sales' },
  { id: 'my-leads', label: 'My Leads', icon: ListFilter, href: '/crm/sales-executive/leads' },
  { id: 'today-visits', label: 'Site Visits', icon: CalendarCheck, href: '/crm/sales-executive/site-visits' },
  { id: 'new-leads', label: 'First Contact Queue', icon: Phone, href: '/crm/sales-executive/leads?status=assigned' },
  { id: 'bookings', label: 'Bookings', icon: Building2, href: '/crm/sales-executive/bookings' },
  { id: 'activity', label: 'Activity Feed', icon: Activity, href: '/crm/sales-executive/activity' },
  { id: 'account', label: 'My Account', icon: User, href: '/crm/sales-executive/account' },
];

const SORT_OPTIONS = [
  { value: 'created_at:desc', label: 'Newest First' },
  { value: 'action_deadline:asc', label: 'SLA Deadline' },
  { value: 'next_followup_at:asc', label: 'Follow-up Due' },
  { value: 'next_site_visit_date:asc', label: 'Site Visit Date' },
  { value: 'status:asc', label: 'Status' },
];

export function SalesExecutiveLeadsListPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = React.useState(searchParams.get('search') ?? '');
  const [search, setSearch] = React.useState(searchParams.get('search') ?? '');
  const [status, setStatus] = React.useState(searchParams.get('status') ?? 'all');
  const [sla, setSla] = React.useState(searchParams.get('sla') ?? 'all');
  const [followupDue, setFollowupDue] = React.useState(searchParams.get('followup_due') ?? 'all');
  const [svStatus, setSvStatus] = React.useState(searchParams.get('site_visit_status') ?? 'all');
  const [bkStatus, setBkStatus] = React.useState(searchParams.get('booking_status') ?? 'all');
  const [source, setSource] = React.useState(searchParams.get('source') ?? 'all');
  const [projectId, setProjectId] = React.useState(searchParams.get('project_id') ?? 'all');
  const [dateFrom, setDateFrom] = React.useState(searchParams.get('date_from') ?? '');
  const [dateTo, setDateTo] = React.useState(searchParams.get('date_to') ?? '');
  const [sortValue, setSortValue] = React.useState(`${searchParams.get('sort_by') ?? 'created_at'}:${searchParams.get('sort_order') ?? 'desc'}`);
  const [page, setPage] = React.useState(Number(searchParams.get('page') ?? '1') || 1);
  const [exporting, setExporting] = React.useState(false);
  const [callTarget, setCallTarget] = React.useState<SeModalLeadTarget | null>(null);
  const [statusTarget, setStatusTarget] = React.useState<SeModalLeadTarget | null>(null);
  const [visitTarget, setVisitTarget] = React.useState<SeModalLeadTarget | null>(null);
  const [bookingTarget, setBookingTarget] = React.useState<SeModalLeadTarget | null>(null);

  // Sync status/booking_status when navigating via sidebar links
  const urlStatus = searchParams.get('status') ?? 'all';
  const urlBkStatus = searchParams.get('booking_status') ?? 'all';
  React.useEffect(() => {
    setStatus(urlStatus);
    setBkStatus(urlBkStatus);
    setPage(1);
  }, [urlStatus, urlBkStatus]);

  React.useEffect(() => {
    const t = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const [sortBy, sortOrder] = sortValue.split(':') as [string, string];

  const params: SeLeadsQueryParams = React.useMemo(() => ({
    search: search || undefined,
    status: status !== 'all' ? status : undefined,
    sla: sla !== 'all' ? sla : undefined,
    followup_due: followupDue !== 'all' ? followupDue : undefined,
    site_visit_status: svStatus !== 'all' ? svStatus : undefined,
    booking_status: bkStatus !== 'all' ? bkStatus : undefined,
    source: source !== 'all' ? source : undefined,
    project_id: projectId !== 'all' ? Number(projectId) : undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    sort_by: sortBy,
    sort_order: sortOrder,
    page,
    limit: 20,
  }), [search, status, sla, followupDue, svStatus, bkStatus, source, projectId, dateFrom, dateTo, sortBy, sortOrder, page]);

  React.useEffect(() => {
    const next = new URLSearchParams();
    if (search) next.set('search', search);
    if (status !== 'all') next.set('status', status);
    if (sla !== 'all') next.set('sla', sla);
    if (followupDue !== 'all') next.set('followup_due', followupDue);
    if (svStatus !== 'all') next.set('site_visit_status', svStatus);
    if (bkStatus !== 'all') next.set('booking_status', bkStatus);
    if (source !== 'all') next.set('source', source);
    if (projectId !== 'all') next.set('project_id', projectId);
    if (dateFrom) next.set('date_from', dateFrom);
    if (dateTo) next.set('date_to', dateTo);
    if (sortBy !== 'created_at' || sortOrder !== 'desc') { next.set('sort_by', sortBy); next.set('sort_order', sortOrder); }
    if (page > 1) next.set('page', String(page));
    router.replace(`${pathname}${next.toString() ? `?${next.toString()}` : ''}`, { scroll: false });
  }, [search, status, sla, followupDue, svStatus, bkStatus, source, projectId, dateFrom, dateTo, sortBy, sortOrder, page, pathname, router]);

  const filtersQuery = useQuery({ queryKey: ['se-leads', 'filters'], queryFn: fetchSeLeadFilters, staleTime: 5 * 60 * 1000 });
  const leadsQuery = useQuery({ queryKey: ['se-leads', 'list', params], queryFn: () => fetchSeLeads(params), staleTime: 20 * 1000 });

  const handleExport = async () => {
    setExporting(true);
    try {
      const f = await downloadSeLeadsExcel(params);
      feedbackModal.success({ title: 'Export Complete', description: `Downloaded ${f}.` });
    } catch {
      feedbackModal.error({ title: 'Export Failed', description: 'Unable to export leads right now.', referenceCode: 'ERR_SE_EXPORT' });
    } finally { setExporting(false); }
  };

  const resetFilters = () => {
    setSearchInput(''); setSearch(''); setStatus('all'); setSla('all'); setFollowupDue('all'); setSvStatus('all'); setBkStatus('all'); setSource('all'); setProjectId('all'); setDateFrom(''); setDateTo(''); setSortValue('created_at:desc'); setPage(1);
  };

  const fo = filtersQuery.data;
  const listData = leadsQuery.data;
  const kpis = listData?.kpis;
  const pagination = listData?.pagination;
  const rows = listData?.data ?? [];

  return (
    <CrmShell
      workspaceTag="Sales"
      roleLabel="Sales Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId={status === 'assigned' ? 'new-leads' : 'my-leads'}
      headerTitle={status === 'assigned' ? 'First Contact Queue' : 'My Leads'}
      headerBadge={pagination ? <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">{pagination.total} assigned</span> : null}
      headerActions={
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void leadsQuery.refetch()} disabled={leadsQuery.isFetching} className="h-9 gap-1.5 bg-card text-xs font-semibold">
            <RefreshCw className={cn('h-3.5 w-3.5', leadsQuery.isFetching && 'animate-spin')} /> Refresh
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleExport()} disabled={exporting || (pagination?.total ?? 0) === 0} className="h-9 gap-1.5 bg-card text-xs font-semibold">
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} Export Excel
          </Button>
        </div>
      }
    >
      {() => (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total', value: kpis?.total ?? 0, tone: 'text-foreground' },
              { label: 'Site Visit Sched.', value: kpis?.sv_scheduled ?? 0, tone: 'text-gold-bronze' },
              { label: 'Site Visit Done', value: kpis?.sv_completed ?? 0, tone: 'text-emerald-verified' },
              { label: 'Bookings Created', value: kpis?.bookings_created ?? 0, tone: 'text-emerald-verified' },
              { label: 'Interested', value: kpis?.interested ?? 0, tone: 'text-gold-bronze' },
              { label: 'SLA Breached', value: kpis?.sla_breached ?? 0, tone: (kpis?.sla_breached ?? 0) > 0 ? 'text-destructive' : 'text-emerald-verified' },
            ].map((k) => (
              <Card key={k.label} className="border-border bg-card shadow-card">
                <CardContent className="p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{k.label}</p>
                  <p className={cn('mt-1.5 text-2xl font-bold tabular-nums', k.tone)}>{leadsQuery.isLoading ? '—' : k.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="border-border bg-card shadow-card">
            <CardContent className="space-y-3 p-4">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                <div className="relative lg:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search lead code, name, mobile..." className="h-9 bg-background pl-8 text-xs" />
                </div>
                <StaticDropdown options={[{ value: 'all', label: 'All Statuses' }, ...(fo?.statuses ?? [])]} value={status} onChange={(v) => { if (typeof v === 'string') { setStatus(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" />
                <StaticDropdown options={[{ value: 'all', label: 'All SLA' }, ...(fo?.sla_options ?? [])]} value={sla} onChange={(v) => { if (typeof v === 'string') { setSla(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" />
                <StaticDropdown options={[{ value: 'all', label: 'All Follow-ups' }, ...(fo?.followup_options ?? [])]} value={followupDue} onChange={(v) => { if (typeof v === 'string') { setFollowupDue(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" />
                <StaticDropdown options={[{ value: 'all', label: 'All Site Visits' }, ...(fo?.site_visit_options ?? [])]} value={svStatus} onChange={(v) => { if (typeof v === 'string') { setSvStatus(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" />
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-44"><StaticDropdown options={[{ value: 'all', label: 'All Bookings' }, ...(fo?.booking_options ?? [])]} value={bkStatus} onChange={(v) => { if (typeof v === 'string') { setBkStatus(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
                <div className="w-36"><StaticDropdown options={[{ value: 'all', label: 'All Sources' }, ...(fo?.sources ?? [])]} value={source} onChange={(v) => { if (typeof v === 'string') { setSource(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
                <div className="w-44"><StaticDropdown options={[{ value: 'all', label: 'All Projects' }, ...(fo?.projects ?? []).map((p) => ({ value: String(p.id), label: p.name }))]} value={projectId} onChange={(v) => { if (typeof v === 'string') { setProjectId(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
                <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="h-9 w-36 bg-background text-xs" />
                <Input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="h-9 w-36 bg-background text-xs" />
                <div className="w-44"><StaticDropdown options={SORT_OPTIONS} value={sortValue} onChange={(v) => { if (typeof v === 'string') { setSortValue(v); setPage(1); } }} searchable={false} clearable={false} className="h-9 bg-background text-xs" /></div>
                <Button type="button" variant="ghost" size="sm" onClick={resetFilters} className="h-9 text-xs">Clear</Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card shadow-card">
            <CardContent className="p-0">
              {leadsQuery.isLoading ? (
                <div className="space-y-3 p-6">{Array.from({ length: 6 }).map((_, i) => (<div key={i} className="h-10 animate-pulse rounded bg-portal-surface-low" />))}</div>
              ) : leadsQuery.isError ? (
                <div className="p-6"><ErrorState title="Unable to load your leads" description="Please try again." onRetry={() => void leadsQuery.refetch()} /></div>
              ) : rows.length === 0 ? (
                <div className="p-8"><EmptyState title="No leads found" description="No assigned sales leads match the current filters." /></div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-xs">
                    <thead className="border-b border-border bg-portal-surface-low/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">Lead</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Project</th>
                        <th className="px-4 py-3">Source</th>
                        <th className="px-4 py-3">Site Visit</th>
                        <th className="px-4 py-3">Booking</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">SLA</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {rows.map((lead) => {
                        const target: SeModalLeadTarget = {
                          id: lead.id,
                          lead_code: lead.lead_code,
                          customer_name: lead.customer.name,
                          customer_mobile: lead.customer.mobile,
                          project_id: lead.project?.id ?? null,
                          project_name: lead.project?.name ?? null,
                          current_status: lead.status,
                        };
                        const isTerminal = ['not_interested', 'lost', 'invalid', 'cancelled'].includes(lead.status);
                        const readyToBook = lead.status === 'ready_for_booking' || lead.site_visit.latest_status === 'completed';
                        return (
                        <tr key={lead.id} onClick={() => router.push(`/crm/sales-executive/leads/${lead.id}`)} className="cursor-pointer transition-colors hover:bg-portal-surface-low/50">
                          <td className="whitespace-nowrap px-4 py-3">
                            <Link href={`/crm/sales-executive/leads/${lead.id}`} onClick={(e) => e.stopPropagation()} className="font-mono font-semibold text-primary hover:underline">{lead.lead_code}</Link>
                            <p className="text-[11px] text-muted-foreground">{formatRelativeTime(lead.created_at)}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3"><p className="font-semibold text-foreground">{lead.customer.name}</p><p className="tabular-nums text-[11px] text-muted-foreground">{lead.customer.mobile}</p></td>
                          <td className="whitespace-nowrap px-4 py-3">{lead.project?.name ?? '—'}</td>
                          <td className="whitespace-nowrap px-4 py-3"><span className="rounded bg-portal-surface-low px-2 py-0.5 text-[11px]">{lead.source_display}</span></td>
                          <td className="whitespace-nowrap px-4 py-3 capitalize">{lead.site_visit.latest_status ? lead.site_visit.latest_status.replace(/_/g, ' ') : '—'}{lead.site_visit.next_scheduled_date ? ` (${lead.site_visit.next_scheduled_date})` : ''}</td>
                          <td className="whitespace-nowrap px-4 py-3 capitalize">{lead.booking.latest_status ? lead.booking.latest_status.replace(/_/g, ' ') : '—'}</td>
                          <td className="whitespace-nowrap px-4 py-3"><span className="rounded-full bg-portal-surface-low px-2 py-0.5 text-[11px] font-semibold">{lead.status_display}</span></td>
                          <td className="whitespace-nowrap px-4 py-3"><span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize', lead.sla.status === 'breached' ? 'bg-destructive/15 text-destructive' : lead.sla.status === 'at_risk' ? 'bg-gold-tint text-gold-tint-foreground' : 'bg-emerald-tint/60 text-emerald-tint-foreground')}>{lead.sla.status.replace('_', ' ')}</span></td>
                          <td className="whitespace-nowrap px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {!isTerminal && lead.project?.id ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={readyToBook ? 'default' : 'outline'}
                                  onClick={() => setBookingTarget(target)}
                                  className="h-7 gap-1 px-2.5 text-[11px]"
                                >
                                  <Building2 className="h-3 w-3" /> Book
                                </Button>
                              ) : null}
                              <Button
                                type="button"
                                size="sm"
                                variant={readyToBook ? 'outline' : 'default'}
                                onClick={() => setCallTarget(target)}
                                className="h-7 gap-1 px-2.5 text-[11px]"
                              >
                                <Phone className="h-3 w-3" /> Call
                              </Button>
                              {!isTerminal && lead.project?.id ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setVisitTarget(target)}
                                  className="h-7 gap-1 px-2.5 text-[11px]"
                                >
                                  <CalendarCheck className="h-3 w-3" /> Visit
                                </Button>
                              ) : null}
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setStatusTarget(target)}
                                className="h-7 gap-1 px-2.5 text-[11px]"
                              >
                                <Tag className="h-3 w-3" /> Status
                              </Button>
                              <Button
                                asChild
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 gap-1 px-2 text-[11px]"
                              >
                                <Link href={`/crm/sales-executive/leads/${lead.id}`}>
                                  <Eye className="h-3 w-3" /> View
                                </Link>
                              </Button>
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

          <SeCallModal lead={callTarget} onClose={() => setCallTarget(null)} onSuccess={async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['se-leads'] }), queryClient.invalidateQueries({ queryKey: ['se-dash'] })]); }} />
          <SeStatusModal lead={statusTarget} onClose={() => setStatusTarget(null)} onSuccess={async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['se-leads'] }), queryClient.invalidateQueries({ queryKey: ['se-dash'] })]); }} />
          <SeScheduleSiteVisitModal lead={visitTarget} onClose={() => setVisitTarget(null)} onSuccess={async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['se-leads'] }), queryClient.invalidateQueries({ queryKey: ['se-dash'] })]); }} />
          <SeCreateBookingModal lead={bookingTarget} open={bookingTarget !== null} onClose={() => setBookingTarget(null)} onSuccess={async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ['se-leads'] }), queryClient.invalidateQueries({ queryKey: ['se-dash'] })]); }} />
        </div>
      )}
    </CrmShell>
  );
}
