'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { decodeRouteId, normalizePartnerLink } from '@/lib/url-id';
import { partnerBookingsApi, type PartnerBookingDetailResponse } from '../api/partner-bookings-api';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function PartnerBookingDetailPage({
  encodedId,
}: {
  encodedId: string;
}): React.JSX.Element {
  const bookingId = decodeRouteId(encodedId);
  const [detail, setDetail] = React.useState<PartnerBookingDetailResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!bookingId) {
      setError('Invalid booking ID.');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void partnerBookingsApi
      .getDetail(bookingId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load booking.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId]);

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
          <Link href="/partner/bookings">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Bookings
          </Link>
        </Button>
        <Card className="p-8 text-center text-sm text-destructive">
          {error ?? 'Booking not found.'}
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/partner/bookings">
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Bookings
        </Link>
      </Button>

      <PageHeader
        title={`${detail.booking_code} · ${detail.status_display}`}
        description={`Booking Date: ${detail.booking_details.booking_date}`}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Customer</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Name:</span> <span className="font-medium text-foreground">{detail.customer.name}</span></p>
            <p><span className="text-muted-foreground">Mobile:</span> <span className="font-mono font-medium text-foreground">{detail.customer.mobile}</span></p>
            <p><span className="text-muted-foreground">Email:</span> <span className="font-medium text-foreground">{detail.customer.email ?? '—'}</span></p>
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Project &amp; Unit</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Project:</span> <span className="font-medium text-foreground">{detail.project.name}</span></p>
            <p><span className="text-muted-foreground">Builder:</span> <span className="font-medium text-foreground">{detail.project.builder.name}</span></p>
            <p><span className="text-muted-foreground">City:</span> <span className="font-medium text-foreground">{detail.project.city.name} ({detail.project.city.state_code})</span></p>
            <p><span className="text-muted-foreground">Unit:</span> <span className="font-mono font-medium text-foreground">{detail.unit.unit_number} · {detail.unit.unit_type ?? '—'} · {detail.unit.area_sqft} sqft</span></p>
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Booking Details</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Booking Value:</span> <span className="font-semibold text-foreground tabular-nums">{formatInr(detail.booking_details.total_value)}</span></p>
            <p><span className="text-muted-foreground">Agreement Value:</span> <span className="font-semibold text-foreground tabular-nums">{formatInr(detail.booking_details.agreement_value)}</span></p>
            <p><span className="text-muted-foreground">Booking Amount:</span> <span className="font-medium text-foreground tabular-nums">{formatInr(detail.booking_details.booking_amount)}</span></p>
            <p className="pt-1">
              <span className="text-muted-foreground">Attributed To:</span>{' '}
              <span className="font-medium text-foreground">
                {detail.attribution.attributed_to_partner.name} (
                {detail.attribution.attributed_to_partner.partner_code})
              </span>
            </p>
            <p>
              <span className="text-muted-foreground">Referral Code:</span>{' '}
              <span className="font-mono text-foreground">
                {detail.attribution.attributed_to_partner.referral_code}
              </span>
            </p>
            <p className="flex items-center gap-1.5 pt-1">
              <Lock className="h-3.5 w-3.5 text-emerald-600" />
              <span className="text-muted-foreground">Attribution Locked Until:</span>{' '}
              <span className="font-medium text-foreground">
                {detail.attribution.attribution_locked_until
                  ? new Date(detail.attribution.attribution_locked_until).toLocaleDateString('en-IN')
                  : '—'}
              </span>
            </p>
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Status Timeline</h2>
          {detail.timeline_preview.length === 0 ? (
            <p className="text-xs text-muted-foreground">No status updates yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {detail.timeline_preview.map((ev, idx) => (
                <li key={idx} className="flex items-center justify-between border-b border-border pb-1.5 last:border-0">
                  <span className="font-medium text-foreground">{ev.display}</span>
                  <span className="text-muted-foreground">
                    {new Date(ev.date).toLocaleDateString('en-IN')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm">
        <div className="space-y-1">
          <h2 className="font-semibold text-foreground">Your Commission</h2>
          {detail.commission ? (
            <p className="text-xs text-muted-foreground">
              Amount:{' '}
              <strong className="text-foreground tabular-nums">
                {formatInr(detail.commission.amount)}
              </strong>{' '}
              · Status: <strong className="text-foreground">{detail.commission.status_display}</strong>
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Commission will be calculated after booking confirmation.
            </p>
          )}
        </div>
        {detail.commission ? (
          <Button variant="outline" size="sm" asChild>
            <Link href={normalizePartnerLink(detail.commission.view_details_link)}>
              View Commission Details <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Link>
          </Button>
        ) : null}
      </Card>

      {detail.cancellation ? (
        <Card className="space-y-2 border-destructive/30 bg-destructive/5 p-5 text-xs">
          <h2 className="text-sm font-semibold text-destructive">Cancellation Info</h2>
          <p><span className="text-muted-foreground">Cancelled At:</span> {detail.cancellation.cancelled_at}</p>
          {detail.cancellation.category_display ? (
            <p><span className="text-muted-foreground">Category:</span> {detail.cancellation.category_display}</p>
          ) : null}
          <p><span className="text-muted-foreground">Reason:</span> {detail.cancellation.reason}</p>
        </Card>
      ) : null}

      {detail.clawback ? (
        <Card className="space-y-1.5 border-amber-500/30 bg-amber-500/10 p-5 text-xs">
          <h2 className="text-sm font-semibold text-amber-700 dark:text-amber-400">Clawback Info</h2>
          <p>
            <span className="text-muted-foreground">Amount:</span>{' '}
            <strong className="text-foreground tabular-nums">{formatInr(detail.clawback.amount)}</strong>{' '}
            · Status: <strong className="capitalize text-foreground">{detail.clawback.status}</strong>
          </p>
          <p><span className="text-muted-foreground">Reason:</span> {detail.clawback.reason}</p>
        </Card>
      ) : null}
    </PageContainer>
  );
}
