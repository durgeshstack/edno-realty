'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/common/states';
import { fetchCustomerEnquiryDetail } from '../api/customer-account.api';
import { AccountShell } from './account-shell';
import { CustomerStatusBadge } from './status-badge';

export function AccountEnquiryDetailPage({ id }: { id: number }) {
  const query = useQuery({
    queryKey: ['customer-account', 'enquiry', id],
    queryFn: () => fetchCustomerEnquiryDetail(id),
    retry: false,
  });

  const detail = query.data;

  return (
    <AccountShell>
      {query.isLoading ? (
        <LoadingState label="Loading enquiry details..." />
      ) : query.isError || !detail ? (
        <ErrorState
          title="Unable to load enquiry"
          description="This enquiry may not exist or you do not have access to view it."
        />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <Link
                href="/account/enquiries"
                className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Enquiries
              </Link>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-mono text-2xl font-bold text-foreground">
                  {detail.lead_code}
                </h1>
                <CustomerStatusBadge label={detail.status_display} tone={detail.status_tone} />
              </div>
            </div>
          </div>

          {/* Project Card */}
          <Card className="flex flex-col justify-between gap-4 rounded-2xl p-5 shadow-card sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                Project
              </p>
              <h2 className="text-lg font-bold text-foreground">{detail.project.name}</h2>
              <p className="text-sm text-muted-foreground">
                {detail.project.builder.name} ·{' '}
                {detail.project.location
                  ? `${detail.project.location}, ${detail.project.city.name}`
                  : detail.project.city.name}
              </p>
            </div>
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link href={detail.project.view_link}>
                View Project
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Status Timeline */}
            <Card className="space-y-4 rounded-2xl p-5 shadow-card">
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Status Timeline
              </h2>
              <ol className="space-y-3">
                {detail.timeline.map((step, i) => (
                  <li key={`${step.date}-${i}`} className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
                    <div>
                      <p className="text-sm font-semibold text-foreground">{step.status}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(step.date).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}{' '}
                        · {step.actor}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>

            {/* Your Enquiry Info */}
            <Card className="space-y-4 rounded-2xl p-5 shadow-card">
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Your Enquiry
              </h2>
              <div className="space-y-2 text-sm">
                <p className="text-muted-foreground">
                  Submitted:{' '}
                  <span className="font-medium text-foreground">
                    {new Date(detail.created_at).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </p>
                {detail.notes ? (
                  <div className="rounded-xl bg-portal-surface-low p-3 text-sm text-foreground">
                    {detail.notes}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No additional message provided.</p>
                )}
              </div>

              {detail.booking ? (
                <div className="rounded-xl border border-emerald-verified/30 bg-emerald-tint p-4 text-emerald-tint-foreground">
                  <p className="text-[11px] font-bold uppercase tracking-wider">Booking</p>
                  <p className="mt-1 font-mono text-sm font-bold">
                    {detail.booking.booking_code} · {detail.booking.status_display}
                  </p>
                  <p className="text-xs">Booking Date: {detail.booking.booking_date}</p>
                </div>
              ) : null}
            </Card>
          </div>

          {/* Linked Site Visits */}
          {detail.site_visits.length > 0 ? (
            <Card className="space-y-3 rounded-2xl p-5 shadow-card">
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Site Visits ({detail.site_visits.length})
              </h2>
              <div className="divide-y divide-border">
                {detail.site_visits.map((sv) => (
                  <Link
                    key={sv.id}
                    href={`/account/site-visits/${sv.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm hover:text-gold-bronze"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-foreground">
                        {sv.site_visit_code}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {sv.scheduled_date}
                        {sv.scheduled_time ? ` · ${sv.scheduled_time}` : ''}
                      </span>
                      <CustomerStatusBadge label={sv.status_display} tone={sv.status_tone} />
                    </div>
                    <span className="text-xs font-bold text-gold-bronze">View Details →</span>
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      )}
    </AccountShell>
  );
}
