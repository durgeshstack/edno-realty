'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/common/states';
import { fetchCustomerSiteVisitDetail } from '../api/customer-account.api';
import { AccountShell } from './account-shell';
import { CustomerStatusBadge } from './status-badge';

export function AccountSiteVisitDetailPage({ id }: { id: number }) {
  const query = useQuery({
    queryKey: ['customer-account', 'site-visit', id],
    queryFn: () => fetchCustomerSiteVisitDetail(id),
    retry: false,
  });

  const detail = query.data;

  return (
    <AccountShell>
      {query.isLoading ? (
        <LoadingState label="Loading site visit details..." />
      ) : query.isError || !detail ? (
        <ErrorState
          title="Unable to load site visit"
          description="This site visit may not exist or you do not have access to view it."
        />
      ) : (
        <div className="space-y-6">
          <div className="space-y-1">
            <Link
              href="/account/site-visits"
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Site Visits
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-2xl font-bold text-foreground">
                {detail.site_visit_code}
              </h1>
              <CustomerStatusBadge label={detail.status_display} tone={detail.status_tone} />
            </div>
          </div>

          <Card className="flex flex-col justify-between gap-4 rounded-2xl p-5 shadow-card sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                Project
              </p>
              <h2 className="text-lg font-bold text-foreground">{detail.project.name}</h2>
              <p className="text-sm text-muted-foreground">{detail.project.location || '—'}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={detail.lead.view_link}>View Enquiry</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href={detail.project.view_link}>
                  View Project <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden rounded-2xl shadow-card">
            <div className="border-b border-border bg-portal-surface-low px-5 py-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Visit Details
              </h2>
            </div>
            <dl className="divide-y divide-border text-sm">
              <div className="grid grid-cols-2 px-5 py-3">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <CustomerStatusBadge label={detail.status_display} tone={detail.status_tone} />
                </dd>
              </div>
              <div className="grid grid-cols-2 px-5 py-3">
                <dt className="text-muted-foreground">Scheduled Date &amp; Time</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {detail.visit.formatted}
                </dd>
              </div>
              {detail.visit.requested_at ? (
                <div className="grid grid-cols-2 px-5 py-3">
                  <dt className="text-muted-foreground">Requested At</dt>
                  <dd className="text-foreground">
                    {new Date(detail.visit.requested_at).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </dd>
                </div>
              ) : null}
              {detail.visit.confirmed_at ? (
                <div className="grid grid-cols-2 px-5 py-3">
                  <dt className="text-muted-foreground">Confirmed At</dt>
                  <dd className="text-foreground">
                    {new Date(detail.visit.confirmed_at).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </dd>
                </div>
              ) : null}
              {detail.visit.completed_at ? (
                <div className="grid grid-cols-2 px-5 py-3">
                  <dt className="text-muted-foreground">Completed At</dt>
                  <dd className="text-foreground">
                    {new Date(detail.visit.completed_at).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </dd>
                </div>
              ) : null}
              <div className="grid grid-cols-2 px-5 py-3">
                <dt className="text-muted-foreground">Team Member</dt>
                <dd className="font-medium text-foreground">{detail.team.executive_display}</dd>
              </div>
            </dl>
          </Card>

          {detail.customer_notes ? (
            <Card className="space-y-2 rounded-2xl p-5 shadow-card">
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Your Notes
              </h2>
              <p className="text-sm text-muted-foreground">{detail.customer_notes}</p>
            </Card>
          ) : null}

          {detail.feedback ? (
            <Card className="space-y-2 rounded-2xl p-5 shadow-card">
              <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                Visit Feedback
              </h2>
              <p className="text-sm text-muted-foreground">{detail.feedback}</p>
            </Card>
          ) : null}

          <p className="text-xs text-muted-foreground">
            Need to reschedule or cancel this visit? Please contact our advisory team directly.
          </p>
        </div>
      )}
    </AccountShell>
  );
}
