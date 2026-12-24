'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  builderCommissionApi,
  type BuilderCommissionItem,
} from '../api/builder-commission-api';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function BuilderCommissionDetailPage(): React.JSX.Element {
  const params = useParams<{ id: string }>();
  const commissionId = Number(params.id);

  const [item, setItem] = React.useState<BuilderCommissionItem | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!Number.isInteger(commissionId) || commissionId <= 0) return;
    setLoading(true);
    builderCommissionApi
      .getDetail(commissionId)
      .then((res) => setItem(res))
      .catch((err) =>
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load commission detail.'),
      )
      .finally(() => setLoading(false));
  }, [commissionId]);

  if (loading && !item) {
    return (
      <PageContainer>
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Loading commission detail...
        </Card>
      </PageContainer>
    );
  }

  if (!item) {
    return (
      <PageContainer className="space-y-4">
        <Card className="p-6 text-sm text-destructive">{errorMsg || 'Commission record not found.'}</Card>
        <Button variant="outline" asChild>
          <Link href="/builder/commissions">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Commission
          </Link>
        </Button>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/builder/commissions"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Commission
          </Link>
          <PageHeader
            title={`${item.booking.booking_code} · ${formatInr(item.calculation.commission_payable)}`}
          />
        </div>

        <Button variant="outline" size="sm" asChild>
          <Link href={item.booking.view_link}>
            View Booking <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-3 p-5 text-xs">
          <h2 className="text-sm font-semibold">Summary</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-muted-foreground">Booking</p>
              <p className="mt-0.5 font-mono font-semibold">{item.booking.booking_code}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Project</p>
              <p className="mt-0.5 font-medium">{item.project.name}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Status</p>
              <p className="mt-0.5 font-medium">{item.status_display}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Calculated At</p>
              <p className="mt-0.5">{new Date(item.calculated_at).toLocaleDateString('en-IN')}</p>
            </div>
          </div>
        </Card>

        <Card className="space-y-3 p-5 text-xs">
          <h2 className="text-sm font-semibold">Calculation Breakdown</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-muted-foreground">Commission %</p>
              <p className="mt-0.5 font-medium">{item.calculation.commission_percent.toFixed(2)}%</p>
            </div>
            <div>
              <p className="text-muted-foreground">Base Amount (Agreement Value)</p>
              <p className="mt-0.5 font-medium tabular-nums">
                {formatInr(item.calculation.base_amount)}
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-muted-foreground">Commission Payable (Owed to Company)</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums">
                {formatInr(item.calculation.commission_payable)}
              </p>
            </div>
          </div>
        </Card>
      </div>

      <Card className="space-y-3 p-5 text-xs">
        <h2 className="text-sm font-semibold">Payment Details (You → Company)</h2>
        {item.status === 'pending' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <p className="text-muted-foreground">Commission Payable</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {formatInr(item.calculation.commission_payable)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Paid to Company</p>
              <p className="mt-0.5 font-medium tabular-nums">{formatInr(0)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Outstanding</p>
              <p className="mt-0.5 font-bold text-amber-600 tabular-nums dark:text-amber-400">
                {formatInr(item.payment.outstanding)}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <p className="text-muted-foreground">Paid Amount (Gross)</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {formatInr(item.payment.paid_to_company)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">TDS Deducted</p>
              <p className="mt-0.5 font-medium tabular-nums">
                {formatInr(item.payment.tds_deducted)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Net Cash Paid</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {item.payment.net_cash_paid !== null ? formatInr(item.payment.net_cash_paid) : '—'}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Outstanding</p>
              <p className="mt-0.5 font-medium tabular-nums">
                {formatInr(item.payment.outstanding)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Paid On</p>
              <p className="mt-0.5">{item.payment.paid_on || '—'}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Payment Reference</p>
              <p className="mt-0.5 font-mono">{item.payment.payment_reference || '—'}</p>
            </div>
          </div>
        )}
      </Card>

      {item.reversal_info ? (
        <Card className="space-y-2 border-destructive/30 bg-destructive/5 p-5 text-xs text-destructive">
          <h2 className="text-sm font-semibold">Reversal Info</h2>
          <p>Reason: {item.reversal_info.reason}</p>
          <p>Reversal Amount: {formatInr(item.reversal_info.reversal_amount)}</p>
          <p>{item.reversal_info.refund_note}</p>
        </Card>
      ) : null}
    </PageContainer>
  );
}
