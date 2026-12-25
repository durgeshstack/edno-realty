'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { decodeRouteId, encodeRouteId } from '@/lib/url-id';
import {
  partnerCommissionApi,
  type PartnerCommissionDetailResponse,
} from '../api/partner-commission-api';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function PartnerCommissionDetailPage({ rawId }: { rawId: string }): React.JSX.Element {
  const commissionId = decodeRouteId(rawId);
  const [detail, setDetail] = React.useState<PartnerCommissionDetailResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!commissionId) {
      setError('Invalid commission identifier.');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    partnerCommissionApi
      .getDetail(commissionId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch(() => {
        if (active) setError('Unable to load commission details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [commissionId]);

  if (loading) {
    return (
      <PageContainer>
        <div className="h-48 animate-pulse rounded-xl bg-muted" />
      </PageContainer>
    );
  }

  if (error || !detail) {
    return (
      <PageContainer className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/partner/commissions">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to My Commission
          </Link>
        </Button>
        <Card className="p-6 text-sm text-destructive">{error ?? 'Commission not found.'}</Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/partner/commissions">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to My Commission
          </Link>
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href={`/partner/bookings/${encodeRouteId(detail.booking.id)}`}>
            View Booking ({detail.booking.booking_code}) <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`${detail.booking.booking_code} · ${formatInr(detail.breakdown.total_amount)}`}
        description={`${detail.project.name} · ${detail.status_display} (Read-only)`}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Summary</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Booking:</span> {detail.booking.booking_code}</p>
            <p><span className="text-muted-foreground">Project:</span> {detail.project.name}</p>
            <p><span className="text-muted-foreground">Agreement Value:</span> {formatInr(detail.booking.agreement_value)}</p>
            <p><span className="text-muted-foreground">Status:</span> <strong>{detail.status_display}</strong></p>
            <p><span className="text-muted-foreground">Calculated At:</span> {new Date(detail.calculated_at).toLocaleDateString('en-IN')}</p>
            <p><span className="text-muted-foreground">Paid At:</span> {detail.paid_at ? new Date(detail.paid_at).toLocaleDateString('en-IN') : '—'}</p>
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Breakdown</h2>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Base Commission ({detail.rule_snapshot.rate_percent.toFixed(2)}%)</span>
              <span className="tabular-nums">{formatInr(detail.breakdown.base_commission_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Flat Bonus</span>
              <span className="tabular-nums">{formatInr(detail.breakdown.flat_bonus_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Extra Rate Bonus</span>
              <span className="tabular-nums">{formatInr(detail.breakdown.extra_rate_bonus_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Campaign Bonus</span>
              <span className="tabular-nums">{formatInr(detail.breakdown.campaign_bonus_amount)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 font-semibold text-foreground">
              <span>Total Commission</span>
              <span className="tabular-nums">{formatInr(detail.breakdown.total_amount)}</span>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Rule Applied (Snapshot)</h2>
          <div className="space-y-1.5 text-xs">
            <p><span className="text-muted-foreground">Rule:</span> {detail.rule_snapshot.rule_name}</p>
            <p><span className="text-muted-foreground">Rule Code:</span> <span className="font-mono">{detail.rule_snapshot.commission_rule_code || '—'}</span></p>
            <p><span className="text-muted-foreground">Base Type:</span> {detail.rule_snapshot.commission_base_type.replace(/_/g, ' ')}</p>
            <p><span className="text-muted-foreground">Slab Period:</span> {detail.rule_snapshot.evaluation_period}</p>
            <p><span className="text-muted-foreground">Calculation Type:</span> {detail.rule_snapshot.slab_calculation_type.replace(/_/g, ' ')}</p>
            {detail.rule_snapshot.slab_unlocked ? (
              <p>
                <span className="text-muted-foreground">Slab Unlocked:</span>{' '}
                {detail.rule_snapshot.slab_unlocked.min_units ?? 0}–
                {detail.rule_snapshot.slab_unlocked.max_units ?? '∞'} units
                {detail.rule_snapshot.slab_unlocked.rate_percent !== undefined
                  ? ` (${detail.rule_snapshot.slab_unlocked.rate_percent}%)`
                  : ''}
              </p>
            ) : null}
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Ledger Entries ({detail.ledger_entries.length})</h2>
          {detail.ledger_entries.length === 0 ? (
            <p className="text-xs text-muted-foreground">No ledger entries linked yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {detail.ledger_entries.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between border-b border-border pb-1.5 last:border-0">
                  <div>
                    <p className="font-medium text-foreground">{entry.entry_type_display}</p>
                    <p className="text-muted-foreground">{new Date(entry.entry_date).toLocaleDateString('en-IN')}</p>
                  </div>
                  <span className="font-semibold tabular-nums">
                    {entry.amount >= 0 ? `+${formatInr(entry.amount)}` : formatInr(entry.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm">
        <div>
          <h2 className="font-semibold text-foreground">Payout Status</h2>
          <p className="text-xs text-muted-foreground">
            Status: <strong className="text-foreground">{detail.payout_info.status.replace(/_/g, ' ')}</strong>
            {detail.payout_info.payout_code ? ` · ${detail.payout_info.payout_code}` : ''}
          </p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/partner/payouts">
            View Payouts <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </Card>

      {detail.clawback ? (
        <Card className="space-y-2 border-destructive/30 bg-destructive/5 p-5 text-xs">
          <h2 className="text-sm font-semibold text-destructive">Clawback Info</h2>
          <p><span className="text-muted-foreground">Amount:</span> <strong>{formatInr(detail.clawback.amount)}</strong></p>
          <p><span className="text-muted-foreground">Reason:</span> {detail.clawback.reason}</p>
          <p><span className="text-muted-foreground">Status:</span> {detail.clawback.status}</p>
        </Card>
      ) : null}
    </PageContainer>
  );
}
