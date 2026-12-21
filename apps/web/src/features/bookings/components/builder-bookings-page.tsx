'use client';

import * as React from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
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
import { daysUntilDeadline, formatINR } from '../data/mock-bookings-data';
import { useBookingsStore } from '../stores/bookings-store';
import type { BookingRecord } from '../types';
import { BookingStatusBadge } from './booking-modals';

export function BuilderBookingsPage(): React.JSX.Element {
  const bookings = useBookingsStore((s) => s.bookings);
  const loadBookings = useBookingsStore((s) => s.loadBookings);
  const builderConfirmAsync = useBookingsStore((s) => s.builderConfirmAsync);
  const rejectAsync = useBookingsStore((s) => s.rejectAsync);

  React.useEffect(() => {
    void loadBookings(true);
  }, [loadBookings]);

  const [confirmTarget, setConfirmTarget] = React.useState<BookingRecord | null>(null);
  const [confirmNotes, setConfirmNotes] = React.useState('');
  const [rejectTarget, setRejectTarget] = React.useState<BookingRecord | null>(null);
  const [rejectReason, setRejectReason] = React.useState('');
  const [notice, setNotice] = React.useState<string | null>(null);

  const pendingList = React.useMemo(
    () => bookings.filter((b) => b.status === 'pending'),
    [bookings],
  );
  const otherList = React.useMemo(
    () => bookings.filter((b) => b.status !== 'pending'),
    [bookings],
  );

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="My Bookings (Builder Portal)"
        description="Confirm or reject CRM-submitted bookings within the auto-cancel window."
      />

      {notice ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">
          {notice}
        </div>
      ) : null}

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          Pending Confirmation ({pendingList.length})
        </h2>
        {pendingList.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground">
            No bookings pending builder confirmation.
          </Card>
        ) : (
          <div className="grid gap-3">
            {pendingList.map((b) => (
              <Card key={b.id} className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">
                      {b.booking_code}
                    </span>
                    <BookingStatusBadge status={b.status} />
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    {b.unit.unit_number} · {b.project.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {b.customer.name} · Booking Amount: {formatINR(b.booking_amount)} · {b.booking_date}
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                    <Clock className="h-3.5 w-3.5" />
                    Auto-cancel in {daysUntilDeadline(b.builder_action_deadline)} day(s)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setRejectReason('');
                      setRejectTarget(b);
                    }}
                  >
                    <XCircle className="mr-1.5 h-4 w-4" /> Reject
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setConfirmNotes('');
                      setConfirmTarget(b);
                    }}
                  >
                    <CheckCircle2 className="mr-1.5 h-4 w-4" /> Confirm
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          Confirmed &amp; Past Bookings ({otherList.length})
        </h2>
        <div className="grid gap-3">
          {otherList.map((b) => (
            <Card key={b.id} className="flex items-center justify-between p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {b.booking_code}
                  </span>
                  <BookingStatusBadge status={b.status} />
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {b.customer.name} · {b.unit.unit_number} · {b.project.name} · {formatINR(b.total_value)}
                </p>
              </div>
            </Card>
          ))}
        </div>
      </div>

      <Dialog open={Boolean(confirmTarget)} onOpenChange={(o) => !o && setConfirmTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Booking</DialogTitle>
            <DialogDescription>
              {confirmTarget?.booking_code} · {confirmTarget?.customer.name} · {confirmTarget?.unit.unit_number}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="builder-confirm-notes">Notes (Optional)</Label>
              <Input
                id="builder-confirm-notes"
                value={confirmNotes}
                onChange={(e) => setConfirmNotes(e.target.value)}
                placeholder="Confirmed. Customer paid token amount at office."
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Confirming will forward this booking to CRM for final verification.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!confirmTarget) return;
                void builderConfirmAsync(confirmTarget.id, confirmNotes).then((res) => {
                  if (res.ok) setNotice(`Confirmed ${confirmTarget.booking_code}. Sent to CRM for final verification.`);
                  else setNotice(res.error ?? 'Failed to confirm booking.');
                  setConfirmTarget(null);
                });
              }}
            >
              Confirm Booking
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Booking</DialogTitle>
            <DialogDescription>
              {rejectTarget?.booking_code} · Unit will be released back to available.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="builder-reject-reason">Reason (Optional)</Label>
            <Input
              id="builder-reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Unit already sold via direct channel"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!rejectTarget) return;
                void rejectAsync(rejectTarget.id, rejectReason || 'Rejected by builder').then((res) => {
                  if (res.ok) setNotice(`Rejected ${rejectTarget.booking_code}. Unit released.`);
                  else setNotice(res.error ?? 'Failed to reject booking.');
                  setRejectTarget(null);
                });
              }}
            >
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
