'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { Button } from '@/components/ui/button';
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
import { usePartnersStore } from '@/features/partners/stores/partners-store';
import { useProjectsStore } from '@/features/projects/stores/projects-store';
import {
  BOOKING_CALL_CENTER_EXECS,
  BOOKING_LEADS_CATALOG,
  BOOKING_PARTNERS_CATALOG,
  BOOKING_PROJECTS_CATALOG,
  BOOKING_SALES_EXECS,
  CANCELLATION_CATEGORY_OPTIONS,
  MAX_BOOKING_REASON_LEN,
  MIN_BOOKING_REASON_LEN,
  formatINR,
  formatISTDateTime,
  validateBookingReason,
} from '../data/mock-bookings-data';
import { useBookingsStore } from '../stores/bookings-store';
import type { BookingRecord, BookingStatus, CancellationCategory } from '../types';

export function BookingStatusBadge({ status }: { status: BookingStatus }): React.JSX.Element {
  const styles: Record<BookingStatus, string> = {
    pending: 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    builder_confirmed: 'border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-400',
    crm_verified: 'border-indigo-500/20 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
    confirmed: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    rejected: 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-400',
    cancelled: 'border-slate-500/20 bg-slate-500/10 text-slate-700 dark:text-slate-400',
    auto_cancelled: 'border-orange-500/20 bg-orange-500/10 text-orange-700 dark:text-orange-400',
  };
  const labels: Record<BookingStatus, string> = {
    pending: 'Pending Builder',
    builder_confirmed: 'Builder Confirmed',
    crm_verified: 'CRM Verified',
    confirmed: 'Confirmed',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
    auto_cancelled: 'Auto-Cancelled',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium', styles[status])}>
      {labels[status]}
    </span>
  );
}

interface CreateBookingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scopedCityId?: number;
  onSuccess: (msg: string) => void;
}

export function CreateBookingModal({
  open,
  onOpenChange,
  scopedCityId,
  onSuccess,
}: CreateBookingModalProps): React.JSX.Element {
  const units = useBookingsStore((s) => s.units);
  const bookings = useBookingsStore((s) => s.bookings);
  const createBookingAsync = useBookingsStore((s) => s.createBookingAsync);
  const liveProjects = useProjectsStore((s) => s.projects);
  const loadProjects = useProjectsStore((s) => s.loadProjects);
  const livePartners = usePartnersStore((s) => s.partners);
  const loadPartners = usePartnersStore((s) => s.loadPartners);

  React.useEffect(() => {
    if (open) {
      void loadProjects(true);
      void loadPartners(true);
    }
  }, [open, loadProjects, loadPartners]);

  const [leadId, setLeadId] = React.useState<number | undefined>(undefined);
  const [projectId, setProjectId] = React.useState<number | undefined>(undefined);
  const [unitId, setUnitId] = React.useState<number | undefined>(undefined);
  const [partnerId, setPartnerId] = React.useState<string>('none');
  const [bookingDate, setBookingDate] = React.useState('2026-12-20');
  const [bookingAmount, setBookingAmount] = React.useState('200000');
  const [totalValue, setTotalValue] = React.useState('');
  const [agreementValue, setAgreementValue] = React.useState('');
  const [salesExecId, setSalesExecId] = React.useState<number | undefined>(BOOKING_SALES_EXECS[0]?.id);
  const [callCenterId, setCallCenterId] = React.useState<string>('none');
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setLeadId(undefined);
      setProjectId(undefined);
      setUnitId(undefined);
      setPartnerId('none');
      setBookingDate('2026-12-20');
      setBookingAmount('200000');
      setTotalValue('');
      setAgreementValue('');
      setSalesExecId(BOOKING_SALES_EXECS[0]?.id);
      setCallCenterId('none');
      setNotes('');
      setError(null);
    }
  }, [open]);

  const selectedLead = React.useMemo(
    () => BOOKING_LEADS_CATALOG.find((l) => l.id === leadId),
    [leadId],
  );

  const projectOptions = React.useMemo<DropdownOption<number>[]>(() => {
    const map = new Map<number, { id: number; label: string; city_id: number }>();
    for (const p of BOOKING_PROJECTS_CATALOG) {
      map.set(p.id, { id: p.id, label: `${p.name} (${p.project_code})`, city_id: p.city_id });
    }
    for (const p of liveProjects) {
      map.set(p.id, { id: p.id, label: `${p.name} (${p.project_code})`, city_id: p.city.id });
    }
    return Array.from(map.values())
      .filter((p) => (scopedCityId ? p.city_id === scopedCityId : true))
      .map((p) => ({ value: p.id, label: p.label }));
  }, [scopedCityId, liveProjects]);

  const unitOptions = React.useMemo<DropdownOption<number>[]>(() => {
    if (!projectId) return [];
    const activeUnitIds = new Set(
      bookings
        .filter((b) => ['pending', 'builder_confirmed', 'crm_verified', 'confirmed'].includes(b.status))
        .map((b) => b.unit.id),
    );
    return units
      .filter(
        (u) =>
          u.project_id === projectId &&
          (u.status === 'available' || u.status === 'on_hold') &&
          !activeUnitIds.has(u.id),
      )
      .map((u) => ({
        value: u.id,
        label: `${u.unit_number} · ${u.unit_type} · ${formatINR(u.price)} (${u.status})`,
      }));
  }, [projectId, units, bookings]);

  const partnerOptions = React.useMemo<DropdownOption<string>[]>(() => {
    const map = new Map<number, { id: number; name: string; partner_code: string; city_ids: number[] }>();
    for (const pt of BOOKING_PARTNERS_CATALOG) {
      map.set(pt.id, pt);
    }
    for (const pt of livePartners) {
      map.set(pt.id, {
        id: pt.id,
        name: pt.name,
        partner_code: pt.partner_code,
        city_ids: pt.cities.map((c) => c.id),
      });
    }
    const projCityId =
      liveProjects.find((p) => p.id === projectId)?.city.id ??
      BOOKING_PROJECTS_CATALOG.find((p) => p.id === projectId)?.city_id;
    const all = Array.from(map.values());
    const filtered = projCityId
      ? all.filter((pt) => pt.city_ids.length === 0 || pt.city_ids.includes(projCityId))
      : all;
    return [
      { value: 'none', label: 'Direct (No Partner)' },
      ...filtered.map((pt) => ({ value: String(pt.id), label: `${pt.name} (${pt.partner_code})` })),
    ];
  }, [projectId, liveProjects, livePartners]);

  function handleLeadChange(id: number | undefined): void {
    setLeadId(id);
    const lead = BOOKING_LEADS_CATALOG.find((l) => l.id === id);
    if (lead) {
      if (lead.preferred_project_id) {
        setProjectId(lead.preferred_project_id);
        setUnitId(undefined);
      }
      setPartnerId(lead.partner_id ? String(lead.partner_id) : 'none');
    }
  }

  function handleUnitChange(id: number | undefined): void {
    setUnitId(id);
    const u = units.find((item) => item.id === id);
    if (u) {
      setTotalValue(String(u.price));
      setAgreementValue(String(u.price));
    }
  }

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (!leadId || !projectId || !unitId || !salesExecId) {
      setError('Lead, Project, Unit, and Sales Executive are required.');
      return;
    }
    const res = await createBookingAsync({
      lead_id: leadId,
      project_id: projectId,
      unit_id: unitId,
      partner_id: partnerId === 'none' ? null : Number(partnerId),
      booking_date: bookingDate,
      booking_amount: Number(bookingAmount),
      total_value: Number(totalValue),
      agreement_value: Number(agreementValue || totalValue),
      sales_exec_id: salesExecId,
      call_center_exec_id: callCenterId === 'none' ? null : Number(callCenterId),
      notes,
    });
    if (!res.ok) {
      setError(res.error ?? 'Failed to create booking.');
      return;
    }
    onSuccess('Booking created. Unit locked (on_hold) and builder notified.');
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Booking</DialogTitle>
          <DialogDescription>
            Create a CRM booking from an active lead. Selected unit will be locked as on_hold until confirmed or cancelled.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Lead *</Label>
              <StaticDropdown<number>
                options={BOOKING_LEADS_CATALOG.map((l) => ({
                  value: l.id,
                  label: `${l.lead_code} · ${l.customer_name} (${l.customer_mobile})`,
                }))}
                value={leadId}
                onChange={(val) => handleLeadChange(val as number | undefined)}
                placeholder="Select lead..."
              />
              {selectedLead ? (
                <p className="text-[11px] text-muted-foreground">
                  Customer: <strong>{selectedLead.customer_name}</strong> ({selectedLead.customer_code}) · {selectedLead.customer_email}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label>Project *</Label>
              <StaticDropdown<number>
                options={projectOptions}
                value={projectId}
                onChange={(val) => {
                  setProjectId(val as number | undefined);
                  setUnitId(undefined);
                }}
                placeholder="Select project..."
              />
            </div>

            <div className="space-y-1.5">
              <Label>Unit *</Label>
              <StaticDropdown<number>
                options={unitOptions}
                value={unitId}
                onChange={(val) => handleUnitChange(val as number | undefined)}
                placeholder={projectId ? 'Select available unit...' : 'Select project first'}
                disabled={!projectId}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Partner (Optional)</Label>
              <StaticDropdown<string>
                options={partnerOptions}
                value={partnerId}
                onChange={(val) => setPartnerId((val as string) ?? 'none')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bk-date">Booking Date *</Label>
              <Input
                id="bk-date"
                type="date"
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bk-amount">Booking Amount (₹) *</Label>
              <Input
                id="bk-amount"
                type="number"
                min={1}
                value={bookingAmount}
                onChange={(e) => setBookingAmount(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bk-total">Total Value (₹) *</Label>
              <Input
                id="bk-total"
                type="number"
                min={1}
                value={totalValue}
                onChange={(e) => setTotalValue(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bk-agreement">Agreement Value (₹)</Label>
              <Input
                id="bk-agreement"
                type="number"
                min={1}
                value={agreementValue}
                onChange={(e) => setAgreementValue(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Sales Executive *</Label>
              <StaticDropdown<number>
                options={BOOKING_SALES_EXECS.map((s) => ({ value: s.id, label: s.name }))}
                value={salesExecId}
                onChange={(val) => setSalesExecId(typeof val === 'number' ? val : undefined)}
                placeholder="Select sales executive..."
              />
            </div>

            <div className="space-y-1.5">
              <Label>Call Center Exec (Optional)</Label>
              <StaticDropdown<string>
                options={[
                  { value: 'none', label: 'None' },
                  ...BOOKING_CALL_CENTER_EXECS.map((c) => ({ value: String(c.id), label: c.name })),
                ]}
                value={callCenterId}
                onChange={(val) => setCallCenterId((val as string) ?? 'none')}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bk-notes">Notes</Label>
              <Input
                id="bk-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Customer visited builder office, paid token amount..."
              />
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Unit will be locked (<code>on_hold</code>) immediately. Builder has 7 days to confirm before auto-cancel.
            </span>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Booking</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface EditBookingModalProps {
  booking: BookingRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (
    bookingId: number,
    input: {
      booking_amount: number;
      agreement_value: number;
      notes: string;
      call_center_exec_id: number | null;
    },
  ) => { ok: boolean; error?: string } | Promise<{ ok: boolean; error?: string }>;
}

export function EditBookingModal({
  booking,
  open,
  onOpenChange,
  onSave,
}: EditBookingModalProps): React.JSX.Element {
  const [bookingAmount, setBookingAmount] = React.useState('');
  const [agreementValue, setAgreementValue] = React.useState('');
  const [callCenterId, setCallCenterId] = React.useState('none');
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (booking && open) {
      setBookingAmount(String(booking.booking_amount));
      setAgreementValue(String(booking.agreement_value));
      setCallCenterId(booking.call_center_exec ? String(booking.call_center_exec.id) : 'none');
      setNotes(booking.notes);
      setError(null);
    }
  }, [booking, open]);

  if (!booking) return <></>;

  async function handleSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!booking) return;
    setError(null);
    const res = await onSave(booking.id, {
      booking_amount: Number(bookingAmount),
      agreement_value: Number(agreementValue),
      notes,
      call_center_exec_id: callCenterId === 'none' ? null : Number(callCenterId),
    });
    if (!res.ok) {
      setError(res.error ?? 'Failed to update booking.');
      return;
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Booking · {booking.booking_code}</DialogTitle>
          <DialogDescription>
            Editable while pending. Structural fields (customer, project, unit, partner, total value) are locked.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/60 bg-muted/30 p-3 text-xs">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3 w-3" />
              <span>Customer:</span>
              <span className="font-medium text-foreground">{booking.customer.name}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3 w-3" />
              <span>Unit:</span>
              <span className="font-medium text-foreground">{booking.unit.unit_number}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3 w-3" />
              <span>Total Value:</span>
              <span className="font-medium text-foreground">{formatINR(booking.total_value)}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-3 w-3" />
              <span>Booking Date:</span>
              <span className="font-medium text-foreground">{booking.booking_date}</span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-bk-amount">Booking Amount (₹) *</Label>
              <Input
                id="edit-bk-amount"
                type="number"
                min={1}
                value={bookingAmount}
                onChange={(e) => setBookingAmount(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-bk-agr">Agreement Value (₹) *</Label>
              <Input
                id="edit-bk-agr"
                type="number"
                min={1}
                value={agreementValue}
                onChange={(e) => setAgreementValue(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Call Center Exec</Label>
              <StaticDropdown<string>
                options={[
                  { value: 'none', label: 'None' },
                  ...BOOKING_CALL_CENTER_EXECS.map((c) => ({ value: String(c.id), label: c.name })),
                ]}
                value={callCenterId}
                onChange={(val) => setCallCenterId((val as string) ?? 'none')}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="edit-bk-notes">Notes</Label>
              <Input
                id="edit-bk-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">Save &amp; Notify Builder</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface CrmVerifyModalProps {
  booking: BookingRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (notes: string) => void;
}

export function CrmVerifyModal({
  booking,
  open,
  onOpenChange,
  onConfirm,
}: CrmVerifyModalProps): React.JSX.Element {
  const [checkAmount, setCheckAmount] = React.useState(false);
  const [checkAgreement, setCheckAgreement] = React.useState(false);
  const [checkCustomer, setCheckCustomer] = React.useState(false);
  const [notes, setNotes] = React.useState('');

  React.useEffect(() => {
    if (open) {
      setCheckAmount(false);
      setCheckAgreement(false);
      setCheckCustomer(false);
      setNotes('');
    }
  }, [open]);

  if (!booking) return <></>;

  const allChecked = checkAmount && checkAgreement && checkCustomer;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Verify Booking</DialogTitle>
          <DialogDescription>
            {booking.booking_code} · {booking.customer.name} · {booking.unit.unit_number}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirmed by {booking.builder.name}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              {formatISTDateTime(booking.builder_confirmed_at)}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Verify booking data:</p>
            {[
              {
                label: `Booking amount matches builder (${formatINR(booking.booking_amount)})`,
                checked: checkAmount,
                set: setCheckAmount,
              },
              {
                label: `Agreement value matches (${formatINR(booking.agreement_value)})`,
                checked: checkAgreement,
                set: setCheckAgreement,
              },
              {
                label: `Customer details correct (${booking.customer.name})`,
                checked: checkCustomer,
                set: setCheckCustomer,
              },
            ].map((item) => (
              <label key={item.label} className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="crm-verify-notes">Notes (Optional)</Label>
            <Input
              id="crm-verify-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Data verified against builder confirmation..."
            />
          </div>

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            Once verified: Unit → <strong>Booked</strong> · Commission calculation triggered · Partner &amp; Builder notified.
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!allChecked}
            onClick={() => {
              onConfirm(notes);
              onOpenChange(false);
            }}
          >
            Verify &amp; Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface CrmRejectModalProps {
  booking: BookingRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

export function CrmRejectModal({
  booking,
  open,
  onOpenChange,
  onConfirm,
}: CrmRejectModalProps): React.JSX.Element {
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  if (!booking) return <></>;

  function handleSubmit(e: React.FormEvent): void {
    e.preventDefault();
    const err = validateBookingReason(reason);
    if (err) {
      setError(err);
      return;
    }
    onConfirm(reason.trim());
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject Booking</DialogTitle>
          <DialogDescription>
            {booking.booking_code} · {booking.customer.name} · {booking.unit.unit_number}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>Builder and sales exec will be notified. Unit {booking.unit.unit_number} will be released to available.</span>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="crm-reject-reason">Reason * (mandatory)</Label>
            <textarea
              id="crm-reject-reason"
              rows={4}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g., Booking amount mismatch — builder confirmed ₹2.5L, CRM shows ₹2L."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>
                {MIN_BOOKING_REASON_LEN}–{MAX_BOOKING_REASON_LEN} characters
              </span>
              <span>
                {reason.trim().length} / {MAX_BOOKING_REASON_LEN}
              </span>
            </div>
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive">
              Reject Booking
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface CancelBookingModalProps {
  booking: BookingRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (category: CancellationCategory, reason: string) => void;
}

export function CancelBookingModal({
  booking,
  open,
  onOpenChange,
  onConfirm,
}: CancelBookingModalProps): React.JSX.Element {
  const [category, setCategory] = React.useState<CancellationCategory>('customer_backed_out');
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setCategory('customer_backed_out');
      setReason('');
      setError(null);
    }
  }, [open]);

  if (!booking) return <></>;

  function handleSubmit(e: React.FormEvent): void {
    e.preventDefault();
    const err = validateBookingReason(reason);
    if (err) {
      setError(err);
      return;
    }
    onConfirm(category, reason.trim());
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel Booking</DialogTitle>
          <DialogDescription>
            {booking.booking_code} · {booking.customer.name} · {booking.unit.unit_number}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {booking.status === 'confirmed' ? (
            <div className="space-y-1 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-300">
              <p className="font-semibold">This booking is CONFIRMED ({formatISTDateTime(booking.confirmed_at)})</p>
              <p>
                Cancellation will release unit {booking.unit.unit_number} to available, trigger commission clawback (within 30-day window), and notify builder + partner.
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              Unit {booking.unit.unit_number} will be released to available immediately.
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Category *</Label>
            <StaticDropdown<CancellationCategory>
              options={CANCELLATION_CATEGORY_OPTIONS}
              value={category}
              onChange={(val) => setCategory((val as CancellationCategory) ?? 'customer_backed_out')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cancel-bk-reason">Reason * (mandatory)</Label>
            <textarea
              id="cancel-bk-reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g., Customer backed out due to family relocation."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>
                {MIN_BOOKING_REASON_LEN}–{MAX_BOOKING_REASON_LEN} characters
              </span>
              <span>
                {reason.trim().length} / {MAX_BOOKING_REASON_LEN}
              </span>
            </div>
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Back
            </Button>
            <Button type="submit" variant="destructive">
              Cancel Booking
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
