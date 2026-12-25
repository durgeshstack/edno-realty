'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Clock, XCircle } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import {
  builderBookingsApi,
  type BuilderBookingDetailResponse,
} from '../api/builder-bookings-api';

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function BuilderBookingDetailPage(): React.JSX.Element {
  const params = useParams<{ id: string }>();
  const bookingId = Number(params.id);

  const [booking, setBooking] = React.useState<BuilderBookingDetailResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [toastMsg, setToastMsg] = React.useState<string | null>(null);

  const [modalMode, setModalMode] = React.useState<'confirm' | 'reject' | null>(null);
  const [actionText, setActionText] = React.useState('');
  const [acting, setActing] = React.useState(false);
  const [modalError, setModalError] = React.useState<string | null>(null);

  const loadDetail = React.useCallback(async () => {
    if (!Number.isInteger(bookingId) || bookingId <= 0) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await builderBookingsApi.getDetail(bookingId);
      setBooking(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load booking detail.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  React.useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking || !modalMode) return;
    setModalError(null);
    if (modalMode === 'reject' && actionText.trim().length > 0 && actionText.trim().length < 10) {
      setModalError('Rejection reason must be at least 10 characters if provided.');
      return;
    }
    setActing(true);
    try {
      const res =
        modalMode === 'confirm'
          ? await builderBookingsApi.confirm(booking.id, actionText.trim() || undefined)
          : await builderBookingsApi.reject(booking.id, actionText.trim() || undefined);
      setModalMode(null);
      setActionText('');
      setToastMsg(res.message);
      showFeedbackFromNotice(res.message);
      setTimeout(() => setToastMsg(null), 4000);
      await loadDetail();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setActing(false);
    }
  };

  if (loading && !booking) {
    return (
      <PageContainer>
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading booking...</Card>
      </PageContainer>
    );
  }

  if (!booking) {
    return (
      <PageContainer className="space-y-4">
        <Card className="p-6 text-sm text-destructive">{errorMsg || 'Booking not found.'}</Card>
        <Button variant="outline" asChild>
          <Link href="/builder/bookings">
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Back to Bookings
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
            href="/builder/bookings"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Bookings
          </Link>
          <PageHeader title={`${booking.booking_code} · ${booking.status_display}`} />
        </div>

        {booking.status === 'pending' && !booking.deadline?.is_expired ? (
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                setModalError(null);
                setActionText('');
                setModalMode('confirm');
              }}
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" /> Confirm Booking
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setModalError(null);
                setActionText('');
                setModalMode('reject');
              }}
            >
              <XCircle className="mr-1.5 h-4 w-4 text-destructive" /> Reject Booking
            </Button>
          </div>
        ) : null}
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

      {booking.status === 'pending' && booking.deadline ? (
        <Card
          className={cn(
            'flex items-center gap-3 p-4 text-xs',
            booking.deadline.is_urgent
              ? 'border-destructive/40 bg-destructive/10 text-destructive'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300',
          )}
        >
          <Clock className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Action Required: Builder Confirmation</p>
            <p className="mt-0.5">
              {booking.deadline.is_expired
                ? 'Deadline has expired.'
                : `Auto-cancel in: ${booking.deadline.days_remaining ?? 0} days, ${booking.deadline.hours_remaining ?? 0} hours`}
              {booking.deadline.deadline
                ? ` · Deadline: ${new Date(booking.deadline.deadline).toLocaleString('en-IN')}`
                : ''}
            </p>
          </div>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Customer */}
        <Card className="space-y-3 p-5 text-xs">
          <h2 className="text-sm font-semibold">Customer</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-muted-foreground">Name</p>
              <p className="mt-0.5 font-medium">{booking.customer.name}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Mobile</p>
              <p className="mt-0.5 font-medium">{booking.customer.mobile}</p>
            </div>
            <div className="col-span-2">
              <p className="text-muted-foreground">Email</p>
              <p className="mt-0.5 font-medium">{booking.customer.email}</p>
            </div>
          </div>
        </Card>

        {/* Project & Unit */}
        <Card className="space-y-3 p-5 text-xs">
          <h2 className="text-sm font-semibold">Project &amp; Unit</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-muted-foreground">Project</p>
              <p className="mt-0.5 font-medium">{booking.project.name}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Unit</p>
              <p className="mt-0.5 font-medium">
                {booking.unit.unit_number} · {booking.unit.unit_type} · {booking.unit.area_sqft} sqft
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Floor</p>
              <p className="mt-0.5 font-medium">{booking.unit.floor || '—'}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Listed Price</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {formatInr(booking.unit.listed_price)}
              </p>
            </div>
          </div>
        </Card>

        {/* Booking Details */}
        <Card className="space-y-3 p-5 text-xs">
          <h2 className="text-sm font-semibold">Booking Details</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-muted-foreground">Booking Date</p>
              <p className="mt-0.5 font-medium">{booking.booking_date}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Booking Amount</p>
              <p className="mt-0.5 font-semibold tabular-nums">{formatInr(booking.booking_amount)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Total Value</p>
              <p className="mt-0.5 font-semibold tabular-nums">{formatInr(booking.total_value)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Agreement Value</p>
              <p className="mt-0.5 font-semibold tabular-nums">
                {formatInr(booking.agreement_value)}
              </p>
            </div>
            {booking.crm_verification_status ? (
              <div className="col-span-2">
                <p className="text-muted-foreground">CRM Verification</p>
                <p className="mt-0.5 font-medium capitalize">{booking.crm_verification_status}</p>
              </div>
            ) : null}
          </div>
        </Card>

        {/* Commission Payable */}
        <Card className="space-y-3 p-5 text-xs">
          <h2 className="text-sm font-semibold">Commission Payable (To Edno Realty)</h2>
          {!booking.commission ? (
            <p className="text-muted-foreground">
              Commission will be calculated after booking confirmation.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-muted-foreground">Commission %</p>
                <p className="mt-0.5 font-medium">{booking.commission.commission_percent}%</p>
              </div>
              <div>
                <p className="text-muted-foreground">Base Amount</p>
                <p className="mt-0.5 font-medium tabular-nums">
                  {formatInr(booking.commission.base_amount)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Payable Amount</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatInr(booking.commission.expected_amount)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Paid to Company</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatInr(booking.commission.paid_amount)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Status</p>
                <p className="mt-0.5 font-medium capitalize">{booking.commission.status}</p>
              </div>
            </div>
          )}
        </Card>
      </div>

      {booking.rejection_info ? (
        <Card className="border-destructive/30 bg-destructive/5 p-4 text-xs text-destructive">
          <p className="font-semibold">
            Rejected by {booking.rejection_info.rejected_by === 'builder' ? 'Builder' : 'CRM Team'}
          </p>
          {booking.rejection_info.reason ? <p className="mt-1">{booking.rejection_info.reason}</p> : null}
        </Card>
      ) : null}

      {booking.cancellation_info ? (
        <Card className="border-border bg-muted/40 p-4 text-xs">
          <p className="font-semibold">Cancellation Info</p>
          {booking.cancellation_info.category ? (
            <p className="mt-1">Category: {booking.cancellation_info.category}</p>
          ) : null}
          {booking.cancellation_info.reason ? (
            <p className="mt-1 text-muted-foreground">Reason: {booking.cancellation_info.reason}</p>
          ) : null}
        </Card>
      ) : null}

      {/* Timeline */}
      <Card className="space-y-3 p-5 text-xs">
        <h2 className="text-sm font-semibold">Status Timeline</h2>
        <ul className="space-y-2.5">
          {booking.timeline.map((ev, idx) => (
            <li
              key={idx}
              className="flex items-start justify-between gap-4 border-b border-border pb-2.5 last:border-0"
            >
              <div>
                <p className="font-medium">{ev.display}</p>
                <p className="text-muted-foreground">
                  {ev.actor_name}
                  {ev.notes ? ` · ${ev.notes}` : ''}
                </p>
              </div>
              <span className="shrink-0 text-muted-foreground">
                {new Date(ev.date).toLocaleString('en-IN')}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      {/* Confirm / Reject Modal */}
      <Dialog open={Boolean(modalMode)} onOpenChange={(open) => !open && setModalMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {modalMode === 'confirm' ? 'Confirm Booking' : 'Reject Booking'} · {booking.booking_code}
            </DialogTitle>
            <DialogDescription>
              {booking.customer.name} · {booking.unit.unit_number} · {booking.project.name}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleAction(e)} className="space-y-4">
            {modalError ? (
              <div className="rounded border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
                {modalError}
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="detail-action-input">
                {modalMode === 'confirm'
                  ? 'Notes (optional)'
                  : 'Reason (optional, 10–500 chars if provided)'}
              </Label>
              <Input
                id="detail-action-input"
                value={actionText}
                onChange={(e) => setActionText(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalMode(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={modalMode === 'reject' ? 'destructive' : 'default'}
                disabled={acting}
              >
                {acting
                  ? 'Processing...'
                  : modalMode === 'confirm'
                    ? 'Confirm Booking'
                    : 'Reject Booking'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
