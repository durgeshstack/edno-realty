'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  History,
  Layers,
  XCircle,
} from 'lucide-react';
import { LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatINR, formatISTDateTime, formatRelativeTime } from '../data/mock-inventory-data';
import { useInventoryStore } from '../stores/inventory-store';
import {
  ChangeStatusBadge,
  ChangeTypeBadge,
  RejectChangeModal,
  VerifyChangeModal,
  formatChangeDiffSummary,
} from './inventory-modals';

export interface InventoryDetailPageProps {
  requestId: number | null;
  roleScope: 'super_admin' | 'city_admin';
  scopedCityId?: number;
}

export function InventoryDetailPage({
  requestId,
  roleScope,
  scopedCityId,
}: InventoryDetailPageProps): React.JSX.Element {
  const requests = useInventoryStore((s) => s.requests);
  const units = useInventoryStore((s) => s.units);
  const isLoading = useInventoryStore((s) => s.isLoading);
  const loadInventory = useInventoryStore((s) => s.loadInventory);
  const verifySingleAsync = useInventoryStore((s) => s.verifySingleAsync);
  const rejectSingleAsync = useInventoryStore((s) => s.rejectSingleAsync);

  React.useEffect(() => {
    void loadInventory(true);
  }, [loadInventory]);

  const req = React.useMemo(
    () => (requestId !== null ? requests.find((r) => r.id === requestId) ?? null : null),
    [requests, requestId],
  );

  const unit = React.useMemo(
    () => (req?.unit_id ? units.find((u) => u.id === req.unit_id) ?? null : null),
    [units, req],
  );

  const unitHistory = React.useMemo(() => {
    if (!req?.unit_id) return [];
    return requests
      .filter((r) => r.unit_id === req.unit_id && r.id !== req.id)
      .sort((a, b) => new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime())
      .slice(0, 5);
  }, [requests, req]);

  const [verifyOpen, setVerifyOpen] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const queuePath =
    roleScope === 'city_admin'
      ? '/city-admin/inventory/verification'
      : '/super-admin/inventory/pending';

  if (!req && isLoading) {
    return (
      <PageContainer>
        <LoadingState label="Loading inventory request..." />
      </PageContainer>
    );
  }

  if (!req) {
    return (
      <PageContainer>
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-foreground">Inventory Change Not Found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The requested inventory change does not exist or the link is invalid.
          </p>
          <Button className="mt-4" variant="outline" asChild>
            <Link href={queuePath}>Back to Verification Queue</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  if (roleScope === 'city_admin' && scopedCityId !== undefined && req.city.id !== scopedCityId) {
    return (
      <PageContainer>
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-destructive">Access Denied</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You don&apos;t have access to this inventory change because it belongs to another city.
          </p>
          <Button className="mt-4" variant="outline" asChild>
            <Link href={queuePath}>Back to Verification Queue</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  const isBookedBlocked = Boolean(unit && (unit.is_booked || unit.status === 'booked' || unit.status === 'sold'));

  const priceDiff =
    req.change_type === 'price' && req.old_value?.price && req.new_value?.price !== undefined
      ? req.new_value.price - req.old_value.price
      : null;
  const priceDiffPct =
    priceDiff !== null && req.old_value?.price
      ? ((priceDiff / req.old_value.price) * 100).toFixed(1)
      : null;

  return (
    <PageContainer className="space-y-6 pb-20">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href={queuePath}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Verification Queue
          </Link>
        </Button>
        <div className="flex items-center gap-2">
          <ChangeTypeBadge type={req.change_type} />
          <ChangeStatusBadge status={req.status} />
        </div>
      </div>

      <PageHeader
        title={`Review Inventory Change · ${req.unit_number}`}
        description={`${req.project.name} (${req.project.project_code}) · ${req.builder.name} · ${req.city.name} (${req.city.state_code})`}
      />

      {feedback ? (
        <div
          className={
            feedback.type === 'ok'
              ? 'rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400'
              : 'rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          {feedback.text}
        </div>
      ) : null}

      {isBookedBlocked && req.status === 'pending' ? (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Unit Booked / Sold:</strong> Manual changes on booked or sold units are blocked. You may reject this request so the builder is notified.
          </span>
        </div>
      ) : null}

      {req.status === 'rejected' && req.rejection_reason ? (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-300">
          <strong>Rejected:</strong> {req.rejection_reason}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Building2 className="h-4 w-4 text-muted-foreground" />
            {req.change_type === 'new_unit' ? 'Proposed New Unit Specs' : 'Current Verified Unit State'}
          </h3>

          {req.change_type === 'new_unit' ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Unit Number</dt>
                <dd className="font-mono font-medium text-foreground">{req.new_value?.unit_number}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Floor</dt>
                <dd className="font-medium text-foreground">{req.new_value?.floor}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Type</dt>
                <dd className="font-medium text-foreground">{req.new_value?.unit_type}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Area</dt>
                <dd className="font-medium text-foreground">{req.new_value?.area_sqft} sqft</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Initial Price</dt>
                <dd className="font-medium text-foreground">{formatINR(req.new_value?.price ?? 0)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Initial Status</dt>
                <dd className="capitalize font-medium text-foreground">{req.new_value?.status}</dd>
              </div>
            </dl>
          ) : unit ? (
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Unit Number</dt>
                <dd className="font-mono font-medium text-foreground">{unit.unit_number}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Floor</dt>
                <dd className="font-medium text-foreground">{unit.floor}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Type</dt>
                <dd className="font-medium text-foreground">{unit.unit_type}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Area</dt>
                <dd className="font-medium text-foreground">{unit.area_sqft} sqft</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Current Verified Price</dt>
                <dd className="font-medium text-foreground">{formatINR(unit.price)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Current Verified Status</dt>
                <dd className="capitalize font-medium text-foreground">{unit.status.replace('_', ' ')}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Last Verified</dt>
                <dd className="text-xs font-medium text-foreground">
                  {formatISTDateTime(unit.last_verified_at)} ({formatRelativeTime(unit.last_verified_at)})
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Unit details unavailable.</p>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
            <Layers className="h-4 w-4 text-muted-foreground" />
            Proposed Change
          </h3>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Change Type</dt>
              <dd className="mt-0.5">
                <ChangeTypeBadge type={req.change_type} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Submitted</dt>
              <dd className="font-medium text-foreground">{formatRelativeTime(req.submitted_at)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Old Value</dt>
              <dd className="font-medium text-foreground">
                {req.change_type === 'price'
                  ? formatINR(req.old_value?.price ?? 0)
                  : req.change_type === 'status'
                    ? (req.old_value?.status ?? '—')
                    : req.change_type === 'removal'
                      ? `${req.old_value?.status ?? 'available'} (${formatINR(0)})`.replace(
                          ` (${formatINR(0)})`,
                          '',
                        )
                      : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">New Value</dt>
              <dd className="font-medium text-foreground">
                {req.change_type === 'price'
                  ? formatINR(req.new_value?.price ?? 0)
                  : req.change_type === 'status'
                    ? (req.new_value?.status ?? '—')
                    : req.change_type === 'new_unit'
                      ? formatINR(req.new_value?.price ?? 0)
                      : 'Soft Delete (Hidden from Customer Portal)'}
              </dd>
            </div>
            {priceDiff !== null && priceDiffPct !== null ? (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Difference</dt>
                <dd
                  className={
                    priceDiff >= 0
                      ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                      : 'font-semibold text-rose-600 dark:text-rose-400'
                  }
                >
                  {priceDiff >= 0 ? '+' : ''}
                  {formatINR(priceDiff)} ({priceDiff >= 0 ? '+' : ''}
                  {priceDiffPct}%)
                </dd>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Submitted By</dt>
              <dd className="font-medium text-foreground">
                {req.builder.name} · {formatISTDateTime(req.submitted_at)}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card className="p-5">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
          <History className="h-4 w-4 text-muted-foreground" />
          Unit Change History (Last 5)
        </h3>
        {unitHistory.length === 0 ? (
          <p className="text-xs text-muted-foreground">No previous changes recorded for this unit.</p>
        ) : (
          <div className="space-y-2.5">
            {unitHistory.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <ChangeTypeBadge type={h.change_type} />
                  <span className="font-medium text-foreground">{formatChangeDiffSummary(h)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <ChangeStatusBadge status={h.status} />
                  <span className="text-muted-foreground">
                    {formatISTDateTime(h.reviewed_at ?? h.submitted_at)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {req.status === 'pending' ? (
        <div className="sticky bottom-4 z-10 flex items-center justify-end gap-3 rounded-xl border border-border bg-card/95 p-4 shadow-lg backdrop-blur">
          <Button variant="destructive" onClick={() => setRejectOpen(true)}>
            <XCircle className="mr-1.5 h-4 w-4" />
            Reject
          </Button>
          <Button disabled={isBookedBlocked} onClick={() => setVerifyOpen(true)}>
            <CheckCircle2 className="mr-1.5 h-4 w-4" />
            Verify &amp; Apply
          </Button>
        </div>
      ) : null}

      <VerifyChangeModal
        request={req}
        open={verifyOpen}
        onOpenChange={setVerifyOpen}
        onConfirm={() => {
          void verifySingleAsync(req.id).then((res) => {
            if (res.ok) {
              setFeedback({ type: 'ok', text: 'Change verified and applied to customer-visible inventory.' });
            } else {
              setFeedback({ type: 'error', text: res.error ?? 'Failed to verify change.' });
            }
          });
        }}
      />

      <RejectChangeModal
        request={req}
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        onConfirm={(reason) => {
          void rejectSingleAsync(req.id, reason).then((res) => {
            if (res.ok) {
              setFeedback({ type: 'ok', text: 'Change rejected. Builder notified.' });
            } else {
              setFeedback({ type: 'error', text: res.error ?? 'Failed to reject change.' });
            }
          });
        }}
      />
    </PageContainer>
  );
}
