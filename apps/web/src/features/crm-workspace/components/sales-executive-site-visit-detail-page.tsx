'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  Building2,
  CalendarCheck,
  CheckCircle2,
  LayoutDashboard,
  ListFilter,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  User,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/common/states';
import { fetchSeSiteVisitDetail } from '../api/sales-executive-site-visits.api';
import { formatIstTimestamp } from '../utils/cc-manager-dashboard.utils';
import { CrmShell, type CrmNavItem } from './crm-shell';
import { SeCallModal } from './se-lead-modals';
import {
  SeSvCancelModal,
  SeSvCompleteModal,
  SeSvRescheduleModal,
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

export function SalesExecutiveSiteVisitDetailPage({ siteVisitId }: { siteVisitId: number }) {
  const queryClient = useQueryClient();
  const [callOpen, setCallOpen] = React.useState(false);
  const [completeOpen, setCompleteOpen] = React.useState(false);
  const [reschOpen, setReschOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);

  const detailQuery = useQuery({
    queryKey: ['se-sv', 'detail', siteVisitId],
    queryFn: () => fetchSeSiteVisitDetail(siteVisitId),
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['se-sv'] }),
      queryClient.invalidateQueries({ queryKey: ['se-leads'] }),
      queryClient.invalidateQueries({ queryKey: ['se-dash'] }),
    ]);
  };

  const sv = detailQuery.data;
  const modalTarget: SeSvModalTarget | null = sv
    ? {
        id: sv.id,
        site_visit_code: sv.site_visit_code,
        customer_name: sv.customer.name,
        project_name: sv.project.name,
        scheduled_date: sv.scheduled_date,
        scheduled_time: sv.scheduled_time,
        reschedule_count: sv.reschedule_count,
      }
    : null;

  return (
    <CrmShell
      workspaceTag="Sales"
      roleLabel="Sales Executive"
      allowedRoles={ALLOWED_ROLES}
      navItems={NAV_ITEMS}
      activeNavId="site-visits"
      headerTitle={sv ? `${sv.site_visit_code} · ${sv.status_display}` : 'Site Visit Detail'}
      headerActions={
        <Button asChild variant="outline" size="sm" className="h-9 gap-1.5 bg-card text-xs font-semibold">
          <Link href="/crm/sales-executive/site-visits"><ArrowLeft className="h-3.5 w-3.5" /> Back to Site Visits</Link>
        </Button>
      }
    >
      {() => {
        if (detailQuery.isLoading) return <div className="flex min-h-[300px] items-center justify-center"><LoadingState label="Loading site visit..." /></div>;
        if (detailQuery.isError || !sv) return <ErrorState title="Unable to load site visit" description="Not found or access restricted." onRetry={() => void detailQuery.refetch()} />;

        return (
          <div className="space-y-6">
            <Card className="border-border bg-card shadow-card">
              <CardContent className="space-y-5 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <span className="font-mono text-sm font-bold text-gold-bronze">{sv.site_visit_code}</span>
                    <h1 className="text-xl font-bold text-foreground">{sv.customer.name}</h1>
                    <p className="text-xs text-muted-foreground">
                      Scheduled: <strong className="font-mono text-foreground">{sv.scheduled_date} {sv.scheduled_time ?? ''}</strong> · Rescheduled {sv.reschedule_count}/5
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {sv.actions_available.can_call ? <Button type="button" size="sm" onClick={() => setCallOpen(true)} className="h-8 gap-1.5 text-xs"><Phone className="h-3.5 w-3.5" /> Call Customer</Button> : null}
                    {sv.actions_available.can_mark_complete ? <Button type="button" variant="outline" size="sm" onClick={() => setCompleteOpen(true)} className="h-8 gap-1.5 text-xs text-emerald-verified"><CheckCircle2 className="h-3.5 w-3.5" /> Mark Complete</Button> : null}
                    {sv.actions_available.can_reschedule ? <Button type="button" variant="outline" size="sm" onClick={() => setReschOpen(true)} className="h-8 gap-1.5 text-xs"><RefreshCw className="h-3.5 w-3.5" /> Reschedule</Button> : null}
                    {sv.actions_available.can_cancel ? <Button type="button" variant="outline" size="sm" onClick={() => setCancelOpen(true)} className="h-8 gap-1.5 border-destructive/40 text-xs text-destructive hover:bg-destructive/10"><XCircle className="h-3.5 w-3.5" /> Cancel</Button> : null}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 text-xs md:grid-cols-2">
                  <div className="space-y-2 rounded-lg bg-portal-surface-low p-4">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Lead & Customer</p>
                    <p>Lead: <Link href={`/crm/sales-executive/leads/${sv.lead.id}`} className="font-mono font-bold text-gold-bronze hover:underline">{sv.lead.lead_code}</Link> ({sv.lead.status_display})</p>
                    <p>Source: <strong>{sv.lead.source_display}</strong></p>
                    <p className="inline-flex items-center gap-1.5 font-mono"><Phone className="h-3.5 w-3.5 text-emerald-verified" />{sv.customer.mobile}</p>
                    {sv.customer.email ? <p className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" />{sv.customer.email}</p> : null}
                  </div>

                  <div className="space-y-2 rounded-lg bg-portal-surface-low p-4">
                    <p className="text-[11px] font-bold uppercase text-muted-foreground">Project</p>
                    <p className="flex items-center gap-1.5 font-semibold text-foreground"><Building2 className="h-3.5 w-3.5" />{sv.project.name}</p>
                    {sv.project.location ? <p className="flex items-center gap-1.5 text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{sv.project.location}</p> : null}
                    {sv.project.builder ? <p className="text-muted-foreground">Builder: {sv.project.builder.name}</p> : null}
                    <p className="text-muted-foreground">Created: {formatIstTimestamp(sv.created_at)}</p>
                  </div>
                </div>

                {sv.feedback || sv.cancellation_reason || sv.notes ? (
                  <div className="space-y-2 rounded-lg border border-border bg-background p-4 text-xs">
                    {sv.feedback ? <div><p className="text-[11px] font-bold uppercase text-muted-foreground">Feedback</p><p className="mt-1 whitespace-pre-wrap">{sv.feedback}</p></div> : null}
                    {sv.cancellation_reason ? <div><p className="text-[11px] font-bold uppercase text-destructive">Cancellation Reason</p><p className="mt-1 whitespace-pre-wrap">{sv.cancellation_reason}</p></div> : null}
                    {sv.notes ? <div><p className="text-[11px] font-bold uppercase text-muted-foreground">Notes</p><p className="mt-1 whitespace-pre-wrap">{sv.notes}</p></div> : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <SeCallModal
              lead={callOpen ? { id: sv.lead.id, lead_code: sv.lead.lead_code, customer_name: sv.customer.name, customer_mobile: sv.customer.mobile, project_id: sv.project.id, project_name: sv.project.name, current_status: sv.lead.status } : null}
              onClose={() => setCallOpen(false)}
              onSuccess={invalidateAll}
            />
            <SeSvCompleteModal visit={completeOpen ? modalTarget : null} onClose={() => setCompleteOpen(false)} onSuccess={invalidateAll} />
            <SeSvRescheduleModal visit={reschOpen ? modalTarget : null} onClose={() => setReschOpen(false)} onSuccess={invalidateAll} />
            <SeSvCancelModal visit={cancelOpen ? modalTarget : null} onClose={() => setCancelOpen(false)} onSuccess={invalidateAll} />
          </div>
        );
      }}
    </CrmShell>
  );
}
