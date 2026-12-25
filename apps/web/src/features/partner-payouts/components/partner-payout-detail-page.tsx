'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Download } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { decodeRouteId } from '@/lib/url-id';
import {
  partnerPayoutsApi,
  type PartnerPayoutDetailResponse,
} from '../api/partner-payouts-api';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function PartnerPayoutDetailPage({ rawId }: { rawId: string }): React.JSX.Element {
  const payoutId = decodeRouteId(rawId);
  const [detail, setDetail] = React.useState<PartnerPayoutDetailResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [cancelModalOpen, setCancelModalOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState('');
  const [cancelling, setCancelling] = React.useState(false);
  const [downloading, setDownloading] = React.useState<'receipt' | 'statement' | null>(null);
  const [actionMessage, setActionMessage] = React.useState<string | null>(null);

  const loadDetail = React.useCallback(async () => {
    if (!payoutId) {
      setError('Invalid payout identifier.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await partnerPayoutsApi.getDetail(payoutId);
      setDetail(res);
    } catch {
      setError('Unable to load payout details.');
    } finally {
      setLoading(false);
    }
  }, [payoutId]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const [cancelError, setCancelError] = React.useState<string | null>(null);

  const handleCancel = async () => {
    if (!detail) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await partnerPayoutsApi.cancelPayout(detail.id, cancelReason);
      setCancelModalOpen(false);
      setCancelReason('');
      setActionMessage(res.message);
      await loadDetail();
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Unable to cancel payout.');
    } finally {
      setCancelling(false);
    }
  };

  const handleDownload = async (kind: 'receipt' | 'statement') => {
    if (!detail) return;
    setDownloading(kind);
    try {
      await partnerPayoutsApi.downloadPdf(detail.id, kind, detail.payout_code);
      setActionMessage(`${kind === 'receipt' ? 'Receipt' : 'Statement'} PDF downloaded.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : `Failed to download ${kind} PDF.`);
    } finally {
      setDownloading(null);
    }
  };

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
          <Link href="/partner/payouts">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to My Payouts
          </Link>
        </Button>
        <Card className="p-6 text-sm text-destructive">{error ?? 'Payout not found.'}</Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/partner/payouts">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to My Payouts
          </Link>
        </Button>
        <div className="flex flex-wrap gap-2">
          {detail.actions_available.can_download_receipt ? (
            <Button
              variant="outline"
              size="sm"
              disabled={downloading !== null}
              onClick={() => void handleDownload('receipt')}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {downloading === 'receipt' ? 'Downloading...' : 'Download Receipt (PDF)'}
            </Button>
          ) : null}
          {detail.actions_available.can_download_statement ? (
            <Button
              variant="outline"
              size="sm"
              disabled={downloading !== null}
              onClick={() => void handleDownload('statement')}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {downloading === 'statement' ? 'Downloading...' : 'Download Statement (PDF)'}
            </Button>
          ) : null}
          {detail.actions_available.can_cancel ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setCancelModalOpen(true)}
            >
              Cancel Payout
            </Button>
          ) : null}
        </div>
      </div>

      {actionMessage ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-400">
          {actionMessage}
        </Card>
      ) : null}

      <PageHeader
        title={`${detail.payout_code} · ${detail.status_display}`}
        description={`Net Payout: ${formatInr(detail.net_amount)}`}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Status Timeline</h2>
          <ul className="space-y-2 text-xs">
            <li className="flex justify-between">
              <span className="text-muted-foreground">Requested</span>
              <span>{new Date(detail.timeline.requested_at).toLocaleString('en-IN')}</span>
            </li>
            {detail.timeline.approved_at ? (
              <li className="flex justify-between">
                <span className="text-muted-foreground">Approved</span>
                <span>{new Date(detail.timeline.approved_at).toLocaleString('en-IN')}</span>
              </li>
            ) : null}
            {detail.timeline.paid_at ? (
              <li className="flex justify-between font-medium text-emerald-600 dark:text-emerald-400">
                <span>Paid</span>
                <span>{new Date(detail.timeline.paid_at).toLocaleString('en-IN')}</span>
              </li>
            ) : null}
            {detail.timeline.cancelled_at ? (
              <li className="flex justify-between font-medium text-destructive">
                <span>Cancelled</span>
                <span>{new Date(detail.timeline.cancelled_at).toLocaleString('en-IN')}</span>
              </li>
            ) : null}
          </ul>
          {detail.cancellation_reason ? (
            <p className="text-xs text-destructive">Reason: {detail.cancellation_reason}</p>
          ) : null}
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Breakdown</h2>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Payable</span>
              <span className="tabular-nums">{formatInr(detail.total_payable)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Clawback Deduction</span>
              <span className="tabular-nums">-{formatInr(detail.clawback_deduction)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">TDS Deduction ({detail.tds_rate_percent}%)</span>
              <span className="tabular-nums">-{formatInr(detail.tds_deduction)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-2 font-bold text-foreground">
              <span>Net Amount</span>
              <span className="tabular-nums">{formatInr(detail.net_amount)}</span>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="space-y-2 p-5 text-sm">
          <h2 className="font-semibold text-foreground">Bank Details</h2>
          <div className="space-y-1 text-xs">
            <p><span className="text-muted-foreground">Bank:</span> {detail.bank_details.bank_name ?? '—'}</p>
            <p><span className="text-muted-foreground">Account Holder:</span> {detail.bank_details.account_holder ?? '—'}</p>
            <p><span className="text-muted-foreground">Account Number:</span> {detail.bank_details.account_number}</p>
            <p><span className="text-muted-foreground">IFSC:</span> {detail.bank_details.ifsc ?? '—'}</p>
          </div>
        </Card>

        {detail.payment_details ? (
          <Card className="space-y-2 p-5 text-sm">
            <h2 className="font-semibold text-foreground">Payment Details</h2>
            <div className="space-y-1 text-xs">
              <p><span className="text-muted-foreground">Mode:</span> {detail.payment_details.payment_mode ?? '—'}</p>
              <p><span className="text-muted-foreground">Reference:</span> <span className="font-mono">{detail.payment_details.payment_reference ?? '—'}</span></p>
              <p><span className="text-muted-foreground">Payout Date:</span> {detail.payment_details.payout_date ?? '—'}</p>
            </div>
          </Card>
        ) : null}
      </div>

      <Card className="space-y-3 p-5 text-sm">
        <h2 className="font-semibold text-foreground">
          Itemized Commissions Included ({detail.itemized_commissions.length})
        </h2>
        {detail.itemized_commissions.length === 0 ? (
          <p className="text-xs text-muted-foreground">No itemized commissions linked.</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {detail.itemized_commissions.map((item, idx) => (
              <li key={idx} className="flex items-center justify-between border-b border-border pb-1.5 last:border-0">
                <div>
                  <span className="font-mono font-medium text-foreground">{item.booking_code}</span>{' '}
                  <span className="text-muted-foreground">· {item.project_name}</span>
                </div>
                <span className="font-semibold tabular-nums">{formatInr(item.commission_amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {detail.clawback_details && detail.clawback_details.length > 0 ? (
        <Card className="space-y-3 border-amber-500/30 bg-amber-500/10 p-5 text-sm">
          <h2 className="font-semibold text-amber-700 dark:text-amber-400">
            Clawback Deductions ({detail.clawback_details.length})
          </h2>
          <ul className="space-y-2 text-xs">
            {detail.clawback_details.map((item, idx) => (
              <li key={idx} className="flex items-center justify-between border-b border-amber-500/20 pb-1.5 last:border-0">
                <span className="text-foreground">{item.reason ?? 'Clawback adjustment'}</span>
                <span className="font-semibold text-destructive tabular-nums">-{formatInr(item.amount)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {detail.notes ? (
        <Card className="space-y-1 p-5 text-xs">
          <h2 className="text-sm font-semibold text-foreground">Notes</h2>
          <p className="text-muted-foreground">{detail.notes}</p>
        </Card>
      ) : null}

      {cancelModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto p-6">
            <h3 className="text-base font-semibold text-foreground">Cancel Payout Request</h3>
            <p className="text-xs text-muted-foreground">
              Cancelling <strong>{detail.payout_code}</strong> ({formatInr(detail.net_amount)}) will
              make your payable commissions available for a future payout request.
            </p>
            {cancelError ? (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {cancelError}
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="cancel-reason">Reason (optional)</Label>
              <Input
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Need to update bank details"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setCancelError(null);
                  setCancelModalOpen(false);
                }}
              >
                Keep Request
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={cancelling}
                onClick={() => void handleCancel()}
              >
                {cancelling ? 'Cancelling...' : 'Cancel Payout'}
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
    </PageContainer>
  );
}
