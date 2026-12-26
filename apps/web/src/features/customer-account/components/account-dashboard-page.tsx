'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Compass,
  MapPin,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { fetchDiscoveryProjects } from '@/features/discovery/api/discovery.api';
import type { DiscoveryProjectCardItem } from '@/features/discovery/types/discovery.types';
import { formatPriceRangeInr, formatRelativeTime } from '@/features/discovery/utils/format';
import { buildProjectDetailHref } from '@/features/property-detail/utils/slug';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  fetchCustomerEnquiries,
  fetchCustomerProfile,
  fetchCustomerSiteVisits,
} from '../api/customer-account.api';
import {
  DASHBOARD_ENQUIRY_FILTERS,
  downloadSiteVisitIcs,
  formatPortalDate,
  formatPortalDateWithWeekday,
  formatPortalTime,
  isActiveEnquiryStatus,
  isUpcomingVisitStatus,
  matchesEnquiryFilter,
  type DashboardEnquiryFilter,
} from '../utils/portal-helpers';
import { AccountShell, useCustomerPortalActions } from './account-shell';
import { EnquiryUpdatesDrawer } from './enquiry-updates-drawer';
import { CustomerStatusBadge } from './status-badge';

function DashboardContent() {
  const { customer, openBookVisit, openProfileDrawer } = useCustomerPortalActions();
  const [enquiryFilter, setEnquiryFilter] = React.useState<DashboardEnquiryFilter>('all');
  const [selectedEnquiryId, setSelectedEnquiryId] = React.useState<number | null>(null);
  const [addedCalIds, setAddedCalIds] = React.useState<Record<number, boolean>>({});

  const profileQuery = useQuery({
    queryKey: ['customer-account', 'profile'],
    queryFn: fetchCustomerProfile,
    staleTime: 60 * 1000,
  });

  const enquiriesQuery = useQuery({
    queryKey: ['customer-account', 'enquiries', 'dashboard'],
    queryFn: () => fetchCustomerEnquiries({ page: 1, limit: 20 }),
    staleTime: 60 * 1000,
  });

  const visitsQuery = useQuery({
    queryKey: ['customer-account', 'site-visits', 'dashboard'],
    queryFn: () => fetchCustomerSiteVisits({ page: 1, limit: 20 }),
    staleTime: 60 * 1000,
  });

  const projectsQuery = useQuery({
    queryKey: ['discovery', 'projects', 'customer-portal-explore'],
    queryFn: () => fetchDiscoveryProjects({ page: 1, limit: 6, sort_by: 'newest' }),
    staleTime: 2 * 60 * 1000,
  });

  const enquiries = React.useMemo(
    () => enquiriesQuery.data?.data ?? [],
    [enquiriesQuery.data],
  );
  const totalEnquiries = enquiriesQuery.data?.pagination.total ?? 0;

  const visits = React.useMemo(
    () => visitsQuery.data?.data ?? [],
    [visitsQuery.data],
  );

  const projects = React.useMemo(
    () => projectsQuery.data?.results ?? [],
    [projectsQuery.data],
  );

  const projectMap = React.useMemo(() => {
    const map = new Map<number, DiscoveryProjectCardItem>();
    for (const p of projects) {
      map.set(p.id, p);
    }
    return map;
  }, [projects]);

  const activeEnquiriesCount = React.useMemo(
    () => enquiries.filter((e) => isActiveEnquiryStatus(e.status)).length,
    [enquiries],
  );

  const upcomingVisits = React.useMemo(
    () => visits.filter((v) => isUpcomingVisitStatus(v.status)),
    [visits],
  );

  const completedVisitsCount = React.useMemo(
    () => visits.filter((v) => v.status === 'completed').length,
    [visits],
  );

  const nextVisit = upcomingVisits[0] ?? null;

  const filteredEnquiries = React.useMemo(
    () => enquiries.filter((e) => matchesEnquiryFilter(e.status, enquiryFilter)),
    [enquiries, enquiryFilter],
  );

  const displayedVisits = React.useMemo(() => {
    const sorted = [...upcomingVisits, ...visits.filter((v) => !isUpcomingVisitStatus(v.status))];
    return sorted.slice(0, 4);
  }, [upcomingVisits, visits]);

  const handleAddToCalendar = (visit: (typeof visits)[number]) => {
    downloadSiteVisitIcs(visit);
    setAddedCalIds((prev) => ({ ...prev, [visit.id]: true }));
  };

  const cityName = profileQuery.data?.city?.name ?? null;
  const exploreProjects = projects.slice(0, 3);

  return (
    <div className="space-y-8">
      {/* Compact Welcome Banner */}
      <section
        aria-label="Welcome banner"
        className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-6 shadow-card md:flex-row md:items-center"
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {cityName ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-bold text-gold-tint-foreground">
                <MapPin className="h-3.5 w-3.5" />
                {cityName}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-portal-surface-low px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-verified" />
              Verified Customer ·{' '}
              <span className="font-mono font-bold tabular-nums text-foreground">
                {customer.customer_code}
              </span>
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Welcome back, {customer.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            Track your upcoming guided tours, Email OTP verified enquiries, and verified projects in
            one calm workspace.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openProfileDrawer}
            className="gap-1.5 bg-background text-xs font-semibold hover:border-gold"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-gold-bronze" />
            Profile &amp; Preferences
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => openBookVisit(null)}
            className="gap-1.5 text-xs font-semibold sm:hidden"
          >
            <Calendar className="h-3.5 w-3.5" />
            Book Visit
          </Button>
        </div>
      </section>

      {/* Quick Activity Summary Strip (4 Minimal Cards) */}
      <section
        aria-label="Activity summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Link
          href="/account/enquiries"
          className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-card p-5 shadow-card transition-colors hover:border-gold"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Total Enquiries
            </span>
            <ClipboardList className="h-4 w-4 text-gold-bronze" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold tabular-nums text-foreground">
              {enquiriesQuery.isLoading ? '—' : totalEnquiries}
            </span>
            <span className="text-xs font-semibold text-emerald-verified">Email OTP Verified</span>
          </div>
        </Link>

        <Link
          href="/account/enquiries"
          className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-card p-5 shadow-card transition-colors hover:border-gold"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Active Enquiries
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-verified" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold tabular-nums text-foreground">
              {enquiriesQuery.isLoading ? '—' : activeEnquiriesCount}
            </span>
            <span className="text-xs text-muted-foreground">In review / active</span>
          </div>
        </Link>

        <Link
          href="/account/site-visits"
          className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-card p-5 shadow-card transition-colors hover:border-gold"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Upcoming Visits
            </span>
            <CalendarClock className="h-4 w-4 text-gold-bronze" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold tabular-nums text-foreground">
              {visitsQuery.isLoading ? '—' : upcomingVisits.length}
            </span>
            <span className="truncate text-xs font-semibold tabular-nums text-gold-bronze">
              {nextVisit
                ? `Next: ${formatPortalDate(nextVisit.scheduled_date)}`
                : 'No visit scheduled'}
            </span>
          </div>
        </Link>

        <Link
          href="/account/site-visits"
          className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-card p-5 shadow-card transition-colors hover:border-gold"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Completed Visits
            </span>
            <CalendarCheck className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-3xl font-bold tabular-nums text-foreground">
              {visitsQuery.isLoading ? '—' : completedVisitsCount}
            </span>
            <span className="text-xs text-muted-foreground">Tours completed</span>
          </div>
        </Link>
      </section>

      {/* Primary 8/4 Split */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left Primary Column (8 cols) */}
        <div className="space-y-8 lg:col-span-8">
          {/* Upcoming Site Visits Timeline */}
          <section
            id="site-visits-timeline"
            aria-label="Upcoming site visits timeline"
            className="space-y-5 rounded-xl border border-border bg-card p-6 shadow-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                  Guided Property Tours
                </p>
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  Upcoming Site Visits
                </h2>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openBookVisit(null)}
                className="gap-1.5 bg-background text-xs font-semibold hover:border-gold"
              >
                <Plus className="h-3.5 w-3.5" />
                Schedule New Visit
              </Button>
            </div>

            {visitsQuery.isLoading ? (
              <LoadingState label="Loading site visits..." />
            ) : visitsQuery.isError ? (
              <ErrorState onRetry={() => void visitsQuery.refetch()} />
            ) : displayedVisits.length === 0 ? (
              <EmptyState
                title="No site visits scheduled yet"
                description="Pick any verified project and request a guided site tour — zero online fees."
                action={
                  <Button type="button" size="sm" onClick={() => openBookVisit(null)}>
                    <Calendar className="h-4 w-4" />
                    Book Site Visit
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {displayedVisits.map((sv) => {
                  const matchedProject = projectMap.get(sv.project.id);
                  const isUpcoming = isUpcomingVisitStatus(sv.status);
                  const projectHref = buildProjectDetailHref(sv.project.id, sv.project.name);

                  return (
                    <article
                      key={sv.id}
                      className={cn(
                        'flex flex-col justify-between gap-4 rounded-xl border border-border p-4 transition-colors hover:border-gold sm:flex-row',
                        isUpcoming ? 'bg-background' : 'bg-portal-surface-low',
                      )}
                    >
                      <div className="flex min-w-0 gap-4">
                        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-border bg-portal-surface-low sm:h-24 sm:w-24">
                          {matchedProject?.cover_image_url ? (
                            <img
                              src={resolveMediaUrl(matchedProject.cover_image_url)}
                              alt={sv.project.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                              <Building2 className="h-7 w-7 opacity-60" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <CustomerStatusBadge label={sv.status_display} tone={sv.status_tone} />
                            <span className="font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                              {sv.site_visit_code}
                            </span>
                          </div>
                          <h3 className="truncate text-base font-bold text-foreground">
                            {sv.project.name}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {matchedProject?.location ? `${matchedProject.location} · ` : ''}
                            Enquiry:{' '}
                            <span className="font-mono font-semibold text-foreground">
                              {sv.lead.lead_code}
                            </span>
                          </p>
                          <p className="text-xs font-semibold tabular-nums text-gold-bronze">
                            {formatPortalDateWithWeekday(sv.scheduled_date)}
                            {sv.scheduled_time ? ` · ${formatPortalTime(sv.scheduled_time)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleAddToCalendar(sv)}
                            className="h-8 bg-card px-2.5 text-xs hover:border-gold"
                          >
                            {addedCalIds[sv.id] ? 'Added ✓' : 'Add to Calendar'}
                          </Button>
                          <Button asChild variant="outline" size="sm" className="h-8 bg-card px-2.5 text-xs hover:border-gold">
                            <Link href={`/account/site-visits/${sv.id}`}>View Details</Link>
                          </Button>
                        </div>
                        <Link
                          href={projectHref}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          View Project
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {visits.length > 0 ? (
              <div className="flex justify-end border-t border-border pt-3">
                <Link
                  href="/account/site-visits"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
                >
                  View All Site Visits ({visitsQuery.data?.pagination.total ?? visits.length})
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : null}
          </section>

          {/* My Enquiries & Callback Requests Table */}
          <section
            id="my-enquiries"
            aria-label="My enquiries and callback requests"
            className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-card"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                  Verified Enquiry Ledger
                </p>
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  My Enquiries &amp; Callback Requests
                </h2>
              </div>

              {/* Filter Pills */}
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Filter enquiries by status"
              >
                {DASHBOARD_ENQUIRY_FILTERS.map((f) => {
                  const active = enquiryFilter === f.value;
                  const count =
                    f.value === 'all'
                      ? enquiries.length
                      : enquiries.filter((e) => matchesEnquiryFilter(e.status, f.value)).length;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setEnquiryFilter(f.value)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'border border-border bg-background text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {f.label}
                      {f.value === 'all' ? ` (${count})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {enquiriesQuery.isLoading ? (
              <LoadingState label="Loading enquiries..." />
            ) : enquiriesQuery.isError ? (
              <ErrorState onRetry={() => void enquiriesQuery.refetch()} />
            ) : filteredEnquiries.length === 0 ? (
              <EmptyState
                title={
                  enquiryFilter === 'all'
                    ? 'No enquiries yet'
                    : 'No enquiries match this status filter'
                }
                description={
                  enquiryFilter === 'all'
                    ? 'Explore verified projects and submit an enquiry to start tracking it here.'
                    : 'Try selecting All to view your full enquiry history.'
                }
                action={
                  enquiryFilter === 'all' ? (
                    <Button asChild size="sm">
                      <Link href="/">Explore Projects</Link>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEnquiryFilter('all')}
                    >
                      Show All Enquiries
                    </Button>
                  )
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border bg-portal-surface-low">
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Project &amp; Verification
                      </th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Enquiry Code
                      </th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Enquiry Date
                      </th>
                      <th className="px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Follow-Up Status
                      </th>
                      <th className="px-4 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Updates
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredEnquiries.slice(0, 8).map((enq) => (
                      <tr
                        key={enq.id}
                        className="transition-colors hover:bg-portal-surface-low/60"
                      >
                        <td className="px-4 py-3.5">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`/account/enquiries/${enq.id}`}
                                className="text-sm font-bold text-foreground hover:text-gold-bronze"
                              >
                                {enq.project.name}
                              </Link>
                              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-tint px-1.5 py-0.5 text-[10px] font-bold text-emerald-tint-foreground">
                                <CheckCircle2 className="h-3 w-3" />
                                Verified
                              </span>
                            </div>
                            <p className="text-[11px] font-semibold text-emerald-verified">
                              Email OTP Verified ✓
                            </p>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold tabular-nums text-foreground">
                          {enq.lead_code}
                        </td>
                        <td className="px-4 py-3.5 text-xs tabular-nums text-muted-foreground">
                          {formatPortalDate(enq.created_at)}
                        </td>
                        <td className="px-4 py-3.5">
                          <CustomerStatusBadge label={enq.status_display} tone={enq.status_tone} />
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedEnquiryId(enq.id)}
                            className="h-8 bg-background px-3 text-xs font-semibold hover:border-gold"
                          >
                            View Updates
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {enquiries.length > 0 ? (
              <div className="flex justify-end border-t border-border pt-3">
                <Link
                  href="/account/enquiries"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-gold-bronze hover:underline"
                >
                  View All Enquiries ({totalEnquiries})
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : null}
          </section>
        </div>

        {/* Right Sticky Panel (4 cols) */}
        <aside
          aria-label="Verification transparency and advisory desk"
          className="space-y-6 lg:sticky lg:top-24 lg:col-span-4"
        >
          {/* Offline Finalization Guarantee Card */}
          <Card className="space-y-4 rounded-xl p-6 shadow-card">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-verified" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-verified">
                Zero Online Payment Guarantee
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Transparent Offline Booking
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Bookings are finalized offline at the builder&apos;s office and dual-verified by our
              team (Builder Confirm + CRM Verify). No direct online booking payments are collected
              on this portal.
            </p>
            <div className="space-y-2 border-t border-border pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Step 1</span>
                <span className="font-semibold text-foreground">
                  Builder Allotment Confirmation
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Step 2</span>
                <span className="font-semibold text-foreground">Edno CRM Dual-Verification</span>
              </div>
            </div>
          </Card>

          {/* Privacy-safe Advisory Desk Card */}
          <Card className="space-y-4 rounded-xl p-6 shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                {cityName ? `${cityName} Advisory Desk` : 'EDNO Advisory Desk'}
              </span>
              <span className="font-mono text-[11px] font-bold text-emerald-verified">ACTIVE</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <UserCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-foreground">EDNO Advisory Team</p>
                <p className="truncate text-xs text-muted-foreground">
                  Guided tours &amp; RERA verification desk
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                onClick={() => openBookVisit(null)}
                className="flex-1 text-xs font-semibold"
              >
                Book Site Visit
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={openProfileDrawer}
                className="flex-1 bg-background text-xs font-semibold hover:border-gold"
              >
                Profile &amp; Devices
              </Button>
            </div>
          </Card>
        </aside>
      </div>

      {/* Bottom 3-Column Verified Projects Grid */}
      <section
        id="explore-projects"
        aria-label="Explore verified projects"
        className="space-y-5 border-t border-border pt-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
              Verified Inventory
            </p>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Explore Verified Projects
            </h2>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground transition-colors hover:text-gold-bronze"
          >
            Explore All Projects
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {projectsQuery.isLoading ? (
          <LoadingState label="Loading verified projects..." />
        ) : projectsQuery.isError ? (
          <ErrorState onRetry={() => void projectsQuery.refetch()} />
        ) : exploreProjects.length === 0 ? (
          <EmptyState
            title="No published projects available"
            description="Check back soon for newly verified properties."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {exploreProjects.map((project) => {
              const detailHref = buildProjectDetailHref(project.id, project.name);
              return (
                <article
                  key={project.id}
                  className="group flex h-full flex-col justify-between overflow-hidden rounded-xl border border-border bg-card shadow-card transition-colors hover:border-gold"
                >
                  <div>
                    <div className="relative h-48 overflow-hidden bg-portal-surface-low">
                      {project.cover_image_url ? (
                        <img
                          src={resolveMediaUrl(project.cover_image_url)}
                          alt={project.name}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <Building2 className="h-10 w-10 opacity-40" />
                        </div>
                      )}
                      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded bg-emerald-tint px-2 py-0.5 text-[11px] font-bold text-emerald-tint-foreground">
                        <CheckCircle2 className="h-3 w-3 text-emerald-verified" />
                        Verified
                      </span>
                      <span className="absolute bottom-3 right-3 rounded bg-primary/85 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
                        {formatRelativeTime(project.updated_at)}
                      </span>
                    </div>

                    <div className="space-y-2 p-5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <span className="truncate">{project.builder.name}</span>
                        <span className="shrink-0">{project.project_type}</span>
                      </div>
                      <h3 className="truncate text-lg font-bold tracking-tight text-foreground">
                        {project.name}
                      </h3>
                      <p className="truncate text-xs text-muted-foreground">
                        {project.location ? `${project.location}, ` : ''}
                        {project.city.name}
                        {project.unit_types.length > 0
                          ? ` · ${project.unit_types.slice(0, 3).join(', ')}`
                          : ''}
                      </p>
                      <div className="flex items-baseline justify-between gap-2 pt-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Price Range
                        </span>
                        <span className="text-base font-bold tabular-nums text-foreground">
                          {formatPriceRangeInr(project.price_range.min, project.price_range.max)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
                        <Link
                          href={detailHref}
                          className="rounded border border-border bg-portal-surface-low px-2 py-1 text-[11px] font-semibold text-foreground transition-colors hover:border-gold"
                        >
                          Floor Plans
                        </Link>
                        <Link
                          href={detailHref}
                          className="rounded border border-border bg-portal-surface-low px-2 py-1 text-[11px] font-semibold text-foreground transition-colors hover:border-gold"
                        >
                          Units ({project.available_units})
                        </Link>
                        <Link
                          href={detailHref}
                          className="rounded border border-border bg-portal-surface-low px-2 py-1 text-[11px] font-semibold text-foreground transition-colors hover:border-gold"
                        >
                          Overview
                        </Link>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-border bg-portal-surface-low px-5 py-3">
                    <Link
                      href={detailHref}
                      className="text-xs font-semibold text-foreground transition-colors hover:text-gold-bronze"
                    >
                      View Details
                    </Link>
                    <button
                      type="button"
                      onClick={() => openBookVisit(project.id)}
                      className="text-xs font-semibold text-emerald-verified hover:underline"
                    >
                      Schedule Site Visit
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <EnquiryUpdatesDrawer
        enquiryId={selectedEnquiryId}
        onClose={() => setSelectedEnquiryId(null)}
      />
    </div>
  );
}

export function AccountDashboardPage() {
  return (
    <AccountShell>
      <DashboardContent />
    </AccountShell>
  );
}
