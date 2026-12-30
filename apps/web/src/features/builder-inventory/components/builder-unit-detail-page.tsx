'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Ban, Clock, DollarSign, Lock, RefreshCw, Trash2 } from 'lucide-react';
import { showFeedbackFromNotice } from '@/components/common/feedback-modal';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn, formatProjectName } from '@/lib/utils';
import {
  builderInventoryApi,
  type BuilderUnitDetailResponse,
  type ProposableUnitStatus,
  type UnitChangeRequestItem,
} from '../api/builder-inventory-api';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function describeChange(r: UnitChangeRequestItem): string {
  if (r.change_type === 'price') {
    const oldP = Number((r.old_value as { price?: number } | null)?.price ?? 0);
    const newP = Number((r.new_value as { price?: number } | null)?.price ?? 0);
    return `${formatInr(oldP)} → ${formatInr(newP)}`;
  }
  if (r.change_type === 'status') {
    const oldS = String((r.old_value as { status?: string } | null)?.status ?? '—');
    const newS = String((r.new_value as { status?: string } | null)?.status ?? '—');
    return `${oldS.replace('_', ' ')} → ${newS.replace('_', ' ')}`;
  }
  if (r.change_type === 'new_unit') {
    const p = Number((r.new_value as { price?: number } | null)?.price ?? 0);
    return `New Unit · ${formatInr(p)}`;
  }
  return 'Unit Removal';
}

export function BuilderUnitDetailPage(): React.JSX.Element {
  const params = useParams<{ id: string }>();
  const unitId = Number(params.id);

  const [unit, setUnit] = React.useState<BuilderUnitDetailResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  // Modals
  const [priceOpen, setPriceOpen] = React.useState(false);
  const [newPrice, setNewPrice] = React.useState('');
  const [priceNotes, setPriceNotes] = React.useState('');

  const [statusOpen, setStatusOpen] = React.useState(false);
  const [newStatus, setNewStatus] = React.useState<ProposableUnitStatus>('blocked');
  const [statusNotes, setStatusNotes] = React.useState('');

  const [removalOpen, setRemovalOpen] = React.useState(false);
  const [removalNotes, setRemovalNotes] = React.useState('');

  const [submitting, setSubmitting] = React.useState(false);
  const [modalError, setModalError] = React.useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    showFeedbackFromNotice(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const loadDetail = React.useCallback(async () => {
    if (!Number.isInteger(unitId) || unitId <= 0) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await builderInventoryApi.getUnitDetail(unitId);
      setUnit(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load unit details.');
    } finally {
      setLoading(false);
    }
  }, [unitId]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading && !unit) {
    return (
      <PageContainer>
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading unit details...</Card>
      </PageContainer>
    );
  }

  if (!unit) {
    return (
      <PageContainer className="space-y-4">
        <Card className="p-6 text-sm text-destructive">{errorMsg || 'Unit not found.'}</Card>
        <Button variant="outline" asChild>
          <Link href="/builder/inventory">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Inventory
          </Link>
        </Button>
      </PageContainer>
    );
  }

  const isBookedOrSold = unit.status === 'booked' || unit.status === 'sold';
  const hasAnyBooking = Boolean(unit.booking_info) || isBookedOrSold;

  const handlePriceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await builderInventoryApi.proposePriceChange(unit.id, {
        new_price: Number(newPrice),
        notes: priceNotes.trim() || undefined,
      });
      setPriceOpen(false);
      showToast(res.message);
      await loadDetail();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to propose price change.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await builderInventoryApi.proposeStatusChange(unit.id, {
        new_status: newStatus,
        notes: statusNotes.trim() || undefined,
      });
      setStatusOpen(false);
      showToast(res.message);
      await loadDetail();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to propose status change.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemovalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setSubmitting(true);
    try {
      const res = await builderInventoryApi.proposeRemoval(unit.id, {
        notes: removalNotes.trim() || undefined,
      });
      setRemovalOpen(false);
      showToast(res.message);
      await loadDetail();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to request removal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelPending = async (requestId: number) => {
    setErrorMsg(null);
    try {
      const res = await builderInventoryApi.cancelChangeRequest(requestId);
      showToast(res.message);
      await loadDetail();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to cancel pending change.');
    }
  };

  const parsedNewPrice = Number(newPrice);
  const priceDiff = Number.isFinite(parsedNewPrice) ? parsedNewPrice - unit.price : 0;
  const pricePct = unit.price > 0 ? ((priceDiff / unit.price) * 100).toFixed(2) : '0.00';

  return (
    <PageContainer className="space-y-6">
      <div className="space-y-1">
        <Link
          href="/builder/inventory"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Inventory
        </Link>
        <PageHeader title={`${unit.unit_number} · ${formatProjectName(unit.project.name)}`} />
      </div>

      {toastMsg ? (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          {toastMsg}
        </Card>
      ) : null}

      {errorMsg ? (
        <Card className="border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {errorMsg}
        </Card>
      ) : null}

      {unit.booking_info ? (
        <Card className="border-blue-500/30 bg-blue-500/10 p-4 text-xs text-blue-800 dark:text-blue-300">
          <strong>Booking Lock:</strong> {unit.booking_info.booking_code} ({unit.booking_info.booking_status}).
          {isBookedOrSold
            ? ' All manual price, status, and removal proposals are blocked while booked/sold.'
            : ' Unit has booking history — removal is blocked.'}
        </Card>
      ) : null}

      {/* Current Verified State */}
      <Card className="space-y-4 p-5">
        <h2 className="text-sm font-semibold">Current Verified State (Customer-Visible)</h2>
        <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
          <div>
            <p className="text-muted-foreground">Unit Number</p>
            <p className="mt-1 inline-flex items-center gap-1 font-mono font-semibold">
              {unit.unit_number} <Lock className="h-3 w-3 text-muted-foreground" aria-label="Locked" />
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Floor</p>
            <p className="mt-1 inline-flex items-center gap-1 font-medium">
              {unit.floor || '—'} <Lock className="h-3 w-3 text-muted-foreground" aria-label="Locked" />
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Unit Type</p>
            <p className="mt-1 inline-flex items-center gap-1 font-medium">
              {unit.unit_type} <Lock className="h-3 w-3 text-muted-foreground" aria-label="Locked" />
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Area</p>
            <p className="mt-1 inline-flex items-center gap-1 font-medium tabular-nums">
              {unit.area_sqft} sqft <Lock className="h-3 w-3 text-muted-foreground" aria-label="Locked" />
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Current Price</p>
            <p className="mt-1 text-base font-bold tabular-nums">{formatInr(unit.price)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Current Status</p>
            <p className="mt-1 font-medium capitalize">{unit.status.replace('_', ' ')}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Last Verified</p>
            <p className="mt-1">
              {unit.last_verified_at
                ? new Date(unit.last_verified_at).toLocaleDateString('en-IN')
                : '—'}
            </p>
          </div>
        </div>
      </Card>

      {/* Pending Changes */}
      {unit.pending_changes.length > 0 ? (
        <Card className="space-y-3 border-amber-500/30 bg-amber-500/5 p-5">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-amber-800 dark:text-amber-300">
            <Clock className="h-4 w-4" /> Pending Changes ({unit.pending_changes.length})
          </h2>
          <div className="space-y-2">
            {unit.pending_changes.map((pc) => (
              <div
                key={pc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card p-3 text-xs"
              >
                <div>
                  <p className="font-medium capitalize">
                    {pc.change_type.replace('_', ' ')}: {describeChange(pc)}
                  </p>
                  <p className="text-muted-foreground">
                    Submitted {new Date(pc.submitted_at).toLocaleString('en-IN')}
                    {pc.notes ? ` · ${pc.notes}` : ''}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCancelPending(pc.id)}
                >
                  <Ban className="mr-1 h-3.5 w-3.5" /> Cancel Pending Change
                </Button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Actions */}
      <Card className="space-y-3 p-5">
        <h2 className="text-sm font-semibold">Propose Change</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={isBookedOrSold}
            onClick={() => {
              setModalError(null);
              setNewPrice(String(unit.price));
              setPriceNotes('');
              setPriceOpen(true);
            }}
          >
            <DollarSign className="mr-1.5 h-3.5 w-3.5" /> Propose Price Change
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={isBookedOrSold}
            onClick={() => {
              setModalError(null);
              setNewStatus(unit.status === 'available' ? 'blocked' : 'available');
              setStatusNotes('');
              setStatusOpen(true);
            }}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Propose Status Change
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-destructive hover:text-destructive"
            disabled={hasAnyBooking}
            onClick={() => {
              setModalError(null);
              setRemovalNotes('');
              setRemovalOpen(true);
            }}
          >
            <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Request Removal
          </Button>
        </div>
      </Card>

      {/* Change History */}
      <Card className="space-y-3 p-5">
        <h2 className="text-sm font-semibold">Change History (Last 10)</h2>
        {unit.change_history.length === 0 ? (
          <p className="text-xs text-muted-foreground">No changes proposed yet for this unit.</p>
        ) : (
          <ul className="space-y-2.5 text-xs">
            {unit.change_history.map((h) => (
              <li
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5 last:border-0"
              >
                <div>
                  <p className="font-medium capitalize">
                    {h.change_type.replace('_', ' ')} · {describeChange(h)}
                  </p>
                  {h.rejection_reason ? (
                    <p className="text-destructive">Reason: {h.rejection_reason}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize',
                      h.status === 'verified'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : h.status === 'rejected'
                          ? 'border-destructive/30 bg-destructive/10 text-destructive'
                          : 'border-border bg-muted text-muted-foreground',
                    )}
                  >
                    {h.status}
                  </span>
                  <span className="text-muted-foreground">
                    {new Date(h.submitted_at).toLocaleDateString('en-IN')}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Propose Price Change Modal */}
      <Dialog open={priceOpen} onOpenChange={setPriceOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Propose Price Change</DialogTitle>
            <DialogDescription>
              Unit {unit.unit_number} · Current Price: {formatInr(unit.price)}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handlePriceSubmit(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="propose-price">New Price (₹) *</Label>
              <Input
                id="propose-price"
                type="number"
                min={1}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                required
              />
              {Number.isFinite(parsedNewPrice) && parsedNewPrice > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Difference: {priceDiff >= 0 ? '+' : ''}
                  {formatInr(priceDiff)} ({priceDiff >= 0 ? '+' : ''}
                  {pricePct}%)
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="price-notes">Notes (optional)</Label>
              <Input
                id="price-notes"
                value={priceNotes}
                onChange={(e) => setPriceNotes(e.target.value)}
                placeholder="Price revision after market survey..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPriceOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Propose Change'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Propose Status Change Modal */}
      <Dialog open={statusOpen} onOpenChange={setStatusOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Propose Status Change</DialogTitle>
            <DialogDescription>
              Unit {unit.unit_number} · Current Status: {unit.status.replace('_', ' ')}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleStatusSubmit(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-4 text-xs">
              {(['available', 'on_hold', 'blocked'] as const)
                .filter((st) => st !== unit.status)
                .map((st) => (
                  <label key={st} className="flex items-center gap-1.5 capitalize">
                    <input
                      type="radio"
                      checked={newStatus === st}
                      onChange={() => setNewStatus(st)}
                    />
                    {st.replace('_', ' ')}
                  </label>
                ))}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="status-notes">Notes (optional)</Label>
              <Input
                id="status-notes"
                value={statusNotes}
                onChange={(e) => setStatusNotes(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStatusOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Propose Change'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Request Removal Modal */}
      <Dialog open={removalOpen} onOpenChange={setRemovalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request Unit Removal</DialogTitle>
            <DialogDescription>
              Removal of {unit.unit_number} will be queued for admin verification before hiding from customer portal.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleRemovalSubmit(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="removal-notes">Notes (optional)</Label>
              <Input
                id="removal-notes"
                value={removalNotes}
                onChange={(e) => setRemovalNotes(e.target.value)}
                placeholder="Duplicate entry..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRemovalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Request Removal'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
