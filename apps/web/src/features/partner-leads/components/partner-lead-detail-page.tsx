'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { decodeRouteId } from '@/lib/url-id';
import { partnerLeadsApi, type PartnerLeadDetailResponse } from '../api/partner-leads-api';

function formatInr(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

export function PartnerLeadDetailPage({ encodedId }: { encodedId: string }): React.JSX.Element {
  const leadId = decodeRouteId(encodedId);
  const [detail, setDetail] = React.useState<PartnerLeadDetailResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!leadId) {
      setError('Invalid lead ID.');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void partnerLeadsApi
      .getDetail(leadId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load lead detail.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [leadId]);

  if (loading) {
    return (
      <PageContainer className="space-y-4">
        <div className="h-8 w-40 animate-pulse rounded bg-muted/60" />
        <Card className="h-64 animate-pulse bg-muted/40" />
      </PageContainer>
    );
  }

  if (error || !detail) {
    return (
      <PageContainer className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/partner/leads">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Leads
          </Link>
        </Button>
        <Card className="p-8 text-center text-sm text-destructive">
          {error ?? 'Lead not found.'}
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/partner/leads">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Leads
        </Link>
      </Button>

      <PageHeader
        title={`${detail.lead_code} · ${detail.status_display}`}
        description={`Submitted on ${new Date(detail.submission.submitted_at).toLocaleString('en-IN')}`}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Customer (Submitted by You)</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Name:</span> <span className="font-medium text-foreground">{detail.customer.name}</span></p>
            <p><span className="text-muted-foreground">Mobile:</span> <span className="font-mono font-medium text-foreground">{detail.customer.mobile}</span></p>
            <p><span className="text-muted-foreground">Email:</span> <span className="font-medium text-foreground">{detail.customer.email ?? '—'}</span></p>
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Project</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Project:</span> <span className="font-medium text-foreground">{detail.project.name}</span></p>
            <p><span className="text-muted-foreground">Builder:</span> <span className="font-medium text-foreground">{detail.project.builder?.name ?? '—'}</span></p>
            <p><span className="text-muted-foreground">City:</span> <span className="font-medium text-foreground">{detail.project.city.name} ({detail.project.city.state_code})</span></p>
            <p><span className="text-muted-foreground">Location:</span> <span className="font-medium text-foreground">{detail.project.location ?? '—'}</span></p>
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Submission &amp; Attribution</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Lead Code:</span> <span className="font-mono font-medium text-foreground">{detail.lead_code}</span></p>
            <p><span className="text-muted-foreground">Referral Code:</span> <span className="font-mono font-medium text-foreground">{detail.submission.source_partner.referral_code}</span></p>
            <p className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-emerald-600" />
              <span className="text-muted-foreground">Attribution Locked Until:</span>{' '}
              <span className="font-medium text-foreground">
                {detail.submission.attribution_locked_until
                  ? new Date(detail.submission.attribution_locked_until).toLocaleDateString('en-IN')
                  : '—'}
              </span>
            </p>
            {detail.submission.notes ? (
              <p><span className="text-muted-foreground">Notes:</span> <span className="text-foreground">{detail.submission.notes}</span></p>
            ) : null}
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Status Timeline</h2>
          {detail.timeline_preview.length === 0 ? (
            <p className="text-xs text-muted-foreground">No timeline events yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {detail.timeline_preview.map((ev, idx) => (
                <li key={idx} className="flex items-center justify-between border-b border-border pb-1.5 last:border-0">
                  <span className="font-medium text-foreground">{ev.event}</span>
                  <span className="text-muted-foreground">{ev.date}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {detail.booking ? (
        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Booking (Read-Only)</h2>
          <div className="grid gap-3 text-xs sm:grid-cols-4">
            <div>
              <span className="text-muted-foreground">Booking Code</span>
              <p className="font-mono font-semibold text-foreground">{detail.booking.booking_code}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Unit</span>
              <p className="font-semibold text-foreground">
                {detail.booking.unit.unit_number} · {detail.booking.unit.unit_type}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Agreement Value</span>
              <p className="font-semibold text-foreground tabular-nums">
                {formatInr(detail.booking.agreement_value)}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Status</span>
              <p className="font-semibold capitalize text-foreground">{detail.booking.status_display}</p>
            </div>
          </div>
        </Card>
      ) : null}

      {detail.commission ? (
        <Card className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm">
          <div className="space-y-1">
            <h2 className="font-semibold text-foreground">Commission</h2>
            <p className="text-xs text-muted-foreground">
              Amount:{' '}
              <strong className="text-foreground tabular-nums">
                {formatInr(detail.commission.amount)}
              </strong>{' '}
              · Status: <strong className="capitalize text-foreground">{detail.commission.status_display}</strong>
            </p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link href={detail.commission.view_details_link}>
              View Commission Details <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        </Card>
      ) : null}
    </PageContainer>
  );
}
