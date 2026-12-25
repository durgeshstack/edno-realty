'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { SiteVisitDetailRecord } from '@real-estate/shared';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrencyInr, formatDateTime } from '@/features/leads/components/lead-badges';
import { encodeRouteId } from '@/lib/url-id';
import { siteVisitsApi } from '../api/site-visits-api';
import { SiteVisitStatusBadge } from './site-visit-badges';
import {
  CancelSiteVisitModal,
  ReassignSiteVisitModal,
  RescheduleSiteVisitModal,
  type SiteVisitExecutiveOption,
} from './site-visit-modals';

export function SiteVisitDetailPage({ siteVisitId }: { siteVisitId: number }) {
  const [visit, setVisit] = React.useState<SiteVisitDetailRecord | null>(null);
  const [executives, setExecutives] = React.useState<SiteVisitExecutiveOption[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);

  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [reassignOpen, setReassignOpen] = React.useState(false);
  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    showFeedbackFromNotice(message);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadAll = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [detailRes, listRes] = await Promise.all([
        siteVisitsApi.getById(siteVisitId),
        siteVisitsApi.list({ page: 1, limit: 1 }),
      ]);
      setVisit(detailRes);
      setExecutives(listRes.options.executives);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load site visit details');
    } finally {
      setIsLoading(false);
    }
  }, [siteVisitId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (isLoading) {
    return (
      <PageContainer>
        <div className="space-y-4">
          <div className="h-10 w-48 animate-pulse rounded-xl bg-muted/60" />
          <div className="h-44 animate-pulse rounded-2xl bg-muted/60" />
          <div className="h-56 animate-pulse rounded-2xl bg-muted/60" />
        </div>
      </PageContainer>
    );
  }

  if (error || !visit) {
    return (
      <PageContainer>
        <Card className="rounded-2xl border-destructive/30">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <AlertTriangle className="h-8 w-8 text-destructive" />
            <div className="text-sm font-medium text-foreground">
              {error ?? 'Site visit not found'}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link href="/city-admin/site-visits">Back to Site Visits</Link>
              </Button>
              <Button onClick={() => void loadAll()}>Retry</Button>
            </div>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <div className="mb-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/city-admin/site-visits">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Site Visits
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${visit.site_visit_code} · ${visit.customer.name}`}
        description={`Scheduled ${visit.scheduled_date} ${visit.scheduled_time ?? ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SiteVisitStatusBadge status={visit.status} />
            {visit.actions_available.can_reassign && (
              <>
                <Button variant="outline" size="sm" onClick={() => setReassignOpen(true)}>
                  <UserCheck className="mr-1.5 h-4 w-4" />
                  Reassign
                </Button>
                <Button variant="outline" size="sm" onClick={() => setRescheduleOpen(true)}>
                  <CalendarClock className="mr-1.5 h-4 w-4" />
                  Reschedule
                </Button>
                <Button variant="destructive" size="sm" onClick={() => setCancelOpen(true)}>
                  <XCircle className="mr-1.5 h-4 w-4" />
                  Cancel
                </Button>
              </>
            )}
          </div>
        }
      />

      {toast && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Basic Info</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Site Visit Code</span>
              <span className="font-medium text-foreground">{visit.site_visit_code}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Scheduled Date / Time</span>
              <span className="font-medium text-foreground">
                {visit.scheduled_date} {visit.scheduled_time ?? ''}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Assigned Executive</span>
              <span className="font-medium text-foreground">
                {visit.assigned_sales_executive?.name ?? 'Unassigned'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Created By</span>
              <span className="text-foreground">
                {visit.created_by?.name ?? '—'} · {formatDateTime(visit.created_at)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Reschedule Count</span>
              <span className="text-foreground">{visit.override_info.reschedule_count}/5</span>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Customer, Project & Lead</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Customer</span>
              <span className="font-medium text-foreground">
                {visit.customer.name} · {visit.customer.mobile}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Project</span>
              <span className="font-medium text-foreground">{visit.project.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Builder</span>
              <span className="text-foreground">{visit.project.builder?.name ?? '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Location</span>
              <span className="text-foreground">{visit.project.location ?? '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Lead</span>
              <Link
                href={`/city-admin/leads/${encodeRouteId(visit.lead.id)}`}
                className="font-medium text-primary hover:underline"
              >
                {visit.lead.lead_code} ({visit.lead.source})
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Customer Feedback</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-foreground">
            {visit.feedback ? (
              <p className="rounded-xl bg-muted/40 p-3">{visit.feedback}</p>
            ) : (
              <p className="text-muted-foreground">No feedback recorded yet.</p>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border shadow-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Booking Link</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {visit.booking ? (
              <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-4 py-3">
                <div>
                  <div className="font-semibold text-foreground">
                    {visit.booking.booking_code} · {visit.booking.status}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatCurrencyInr(visit.booking.total_value)}
                  </div>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/city-admin/bookings/verification">
                    View <ExternalLink className="ml-1 h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            ) : (
              <p className="text-muted-foreground">No booking linked to this lead yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-border shadow-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Status History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {visit.status_history.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              No status history entries recorded yet.
            </div>
          ) : (
            visit.status_history.map((h) => (
              <div
                key={h.id}
                className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm"
              >
                <div>
                  <div className="font-medium text-foreground">
                    {h.from_status ? `${h.from_status} → ${h.to_status}` : h.to_status}
                  </div>
                  {h.notes && <div className="mt-0.5 text-xs text-foreground">{h.notes}</div>}
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    By {h.changed_by?.name ?? 'System'}
                  </div>
                </div>
                <div className="shrink-0 text-xs text-muted-foreground">
                  {formatDateTime(h.created_at)}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <CancelSiteVisitModal
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        visit={{
          id: visit.id,
          site_visit_code: visit.site_visit_code,
          customer_name: visit.customer.name,
          scheduled_date: visit.scheduled_date,
          scheduled_time: visit.scheduled_time,
          executive_name: visit.assigned_sales_executive?.name ?? null,
        }}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />

      <ReassignSiteVisitModal
        open={reassignOpen}
        onOpenChange={setReassignOpen}
        visit={{
          id: visit.id,
          site_visit_code: visit.site_visit_code,
          customer_name: visit.customer.name,
          current_executive_id: visit.assigned_sales_executive?.id ?? null,
          current_executive_name: visit.assigned_sales_executive?.name ?? null,
        }}
        executives={executives}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />

      <RescheduleSiteVisitModal
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
        visit={{
          id: visit.id,
          site_visit_code: visit.site_visit_code,
          customer_name: visit.customer.name,
          scheduled_date: visit.scheduled_date,
          scheduled_time: visit.scheduled_time,
          reschedule_count: visit.override_info.reschedule_count,
        }}
        onSuccess={(msg) => {
          showToast(msg);
          void loadAll();
        }}
      />
    </PageContainer>
  );
}
