'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Edit,
  FileText,
  History,
  Trash2,
  Upload,
  User,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { DropdownOption } from '@real-estate/shared';
import { LoadingState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { BOOKING_DOC_TYPE_OPTIONS, formatINR, formatISTDateTime } from '../data/mock-bookings-data';
import { useBookingsStore } from '../stores/bookings-store';
import type { BookingDocType } from '../types';
import {
  BookingStatusBadge,
  CancelBookingModal,
  CrmRejectModal,
  CrmVerifyModal,
  EditBookingModal,
} from './booking-modals';

export interface BookingDetailPageProps {
  bookingId: number | null;
  roleScope: 'super_admin' | 'city_admin';
  scopedCityId?: number;
}

const DOC_TYPE_DROPDOWN: DropdownOption<BookingDocType>[] = BOOKING_DOC_TYPE_OPTIONS;

export function BookingDetailPage({
  bookingId,
  roleScope,
  scopedCityId,
}: BookingDetailPageProps): React.JSX.Element {
  const bookings = useBookingsStore((s) => s.bookings);
  const isLoading = useBookingsStore((s) => s.isLoading);
  const loadBookings = useBookingsStore((s) => s.loadBookings);
  const editBookingAsync = useBookingsStore((s) => s.editBookingAsync);
  const crmVerifyAsync = useBookingsStore((s) => s.crmVerifyAsync);
  const rejectAsync = useBookingsStore((s) => s.rejectAsync);
  const cancelBookingAsync = useBookingsStore((s) => s.cancelBookingAsync);
  const uploadDocumentAsync = useBookingsStore((s) => s.uploadDocumentAsync);
  const deleteDocumentAsync = useBookingsStore((s) => s.deleteDocumentAsync);

  React.useEffect(() => {
    void loadBookings(true);
  }, [loadBookings]);

  const booking = React.useMemo(
    () => (bookingId !== null ? bookings.find((b) => b.id === bookingId) ?? null : null),
    [bookings, bookingId],
  );

  const [editOpen, setEditOpen] = React.useState(false);
  const [verifyOpen, setVerifyOpen] = React.useState(false);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [docType, setDocType] = React.useState<BookingDocType>('booking_form');
  const [selectedFileName, setSelectedFileName] = React.useState('');
  const [feedback, setFeedback] = React.useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const listPath =
    roleScope === 'city_admin' ? '/city-admin/bookings/verification' : '/super-admin/bookings';

  if (!booking && isLoading) {
    return (
      <PageContainer>
        <LoadingState label="Loading booking details..." />
      </PageContainer>
    );
  }

  if (!booking) {
    return (
      <PageContainer>
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-foreground">Booking Not Found</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            The requested booking does not exist or the link is invalid.
          </p>
          <Button className="mt-4" variant="outline" asChild>
            <Link href={listPath}>Back to Bookings</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  if (roleScope === 'city_admin' && scopedCityId !== undefined && booking.project.city.id !== scopedCityId) {
    return (
      <PageContainer>
        <Card className="p-8 text-center">
          <h2 className="text-lg font-semibold text-destructive">Access Denied</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You don&apos;t have access to this booking because it belongs to another city.
          </p>
          <Button className="mt-4" variant="outline" asChild>
            <Link href={listPath}>Back to Bookings</Link>
          </Button>
        </Card>
      </PageContainer>
    );
  }

  const canCancel = ['pending', 'builder_confirmed', 'crm_verified', 'confirmed'].includes(
    booking.status,
  );

  return (
    <PageContainer className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild>
          <Link href={listPath}>
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Bookings
          </Link>
        </Button>
        <BookingStatusBadge status={booking.status} />
      </div>

      <PageHeader
        title={`${booking.booking_code} · ${booking.customer.name}`}
        description={`${booking.project.name} (${booking.project.city.name}) · Unit ${booking.unit.unit_number} · ${booking.booking_date}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {booking.status === 'pending' ? (
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Edit className="mr-1.5 h-4 w-4" /> Edit
              </Button>
            ) : null}
            {booking.status === 'builder_confirmed' ? (
              <>
                <Button variant="destructive" size="sm" onClick={() => setRejectOpen(true)}>
                  <XCircle className="mr-1.5 h-4 w-4" /> Reject
                </Button>
                <Button size="sm" onClick={() => setVerifyOpen(true)}>
                  <CheckCircle2 className="mr-1.5 h-4 w-4" /> Verify &amp; Confirm
                </Button>
              </>
            ) : null}
            {canCancel ? (
              <Button variant="outline" size="sm" onClick={() => setCancelOpen(true)}>
                <Trash2 className="mr-1.5 h-4 w-4" /> Cancel Booking
              </Button>
            ) : null}
          </div>
        }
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

      {booking.status === 'cancelled' && booking.clawback_status !== 'none' ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          <strong>Clawback Status:</strong>{' '}
          {booking.clawback_status === 'triggered'
            ? 'Full commission clawback triggered (cancelled within 30-day window).'
            : 'Cancelled after 30-day window — flagged for manual Accountant review.'}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
              <User className="h-4 w-4 text-muted-foreground" />
              Customer &amp; Attribution
            </h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Customer</dt>
                <dd className="font-medium text-foreground">
                  {booking.customer.name} ({booking.customer.customer_code})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Mobile / Email</dt>
                <dd className="font-medium text-foreground">
                  {booking.customer.mobile} · {booking.customer.email}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Partner</dt>
                <dd className="font-medium text-foreground">
                  {booking.partner
                    ? `${booking.partner.name} (${booking.partner.partner_code})`
                    : 'Direct (No Partner)'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Sales / Call Center</dt>
                <dd className="font-medium text-foreground">
                  {booking.sales_exec.name}
                  {booking.call_center_exec ? ` · ${booking.call_center_exec.name}` : ''}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              Project, Unit &amp; Financials
            </h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Project</dt>
                <dd className="font-medium text-foreground">
                  {booking.project.name} ({booking.project.project_code})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Builder</dt>
                <dd className="font-medium text-foreground">{booking.builder.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Unit</dt>
                <dd className="font-medium text-foreground">
                  {booking.unit.unit_number} · {booking.unit.unit_type} · {booking.unit.area_sqft} sqft
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Booking Date</dt>
                <dd className="font-medium text-foreground">{booking.booking_date}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Booking Amount</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {formatINR(booking.booking_amount)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Total / Agreement Value</dt>
                <dd className="font-medium tabular-nums text-foreground">
                  {formatINR(booking.total_value)} / {formatINR(booking.agreement_value)}
                </dd>
              </div>
              {booking.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Notes</dt>
                  <dd className="text-foreground">{booking.notes}</dd>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
              <FileText className="h-4 w-4 text-muted-foreground" />
              Documents ({booking.documents.length})
            </h3>
            {booking.documents.length === 0 ? (
              <p className="mb-4 text-xs text-muted-foreground">No documents uploaded yet.</p>
            ) : (
              <div className="mb-4 space-y-2">
                {booking.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-foreground">{doc.file_name}</p>
                      <p className="capitalize text-muted-foreground">
                        {doc.doc_type.replace('_', ' ')} · {doc.uploaded_by}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        void deleteDocumentAsync(booking.id, doc.id);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
              <div className="w-40">
                <StaticDropdown<BookingDocType>
                  options={DOC_TYPE_DROPDOWN}
                  value={docType}
                  onChange={(val) => setDocType((val as BookingDocType) ?? 'booking_form')}
                />
              </div>
              <Input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setSelectedFileName(e.target.files?.[0]?.name ?? '')}
                className="max-w-xs text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!selectedFileName}
                onClick={() => {
                  void uploadDocumentAsync(booking.id, docType, selectedFileName).then((res) => {
                    if (res.ok) {
                      setSelectedFileName('');
                      setFeedback({ type: 'ok', text: 'Document uploaded.' });
                    } else {
                      setFeedback({ type: 'error', text: res.error ?? 'Upload failed.' });
                    }
                  });
                }}
              >
                <Upload className="mr-1.5 h-3.5 w-3.5" /> Upload
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Wallet className="h-4 w-4 text-muted-foreground" />
              Commission Status
            </h3>
            {booking.partner ? (
              <div className="space-y-1 text-xs">
                <p className="font-medium text-foreground">
                  Partner Commission: {formatINR(booking.commission_amount)}
                </p>
                <p className="capitalize text-muted-foreground">
                  Status: {booking.commission_status.replace(/_/g, ' ')}
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">Direct booking — no partner commission.</p>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
              <History className="h-4 w-4 text-muted-foreground" />
              Status Timeline
            </h3>
            <div className="space-y-3">
              {booking.status_history.map((h) => (
                <div key={h.id} className="border-l-2 border-border pl-3 text-xs">
                  <p className="font-semibold capitalize text-foreground">
                    {h.to_status.replace('_', ' ')}
                  </p>
                  <p className="text-muted-foreground">
                    {h.changed_by} · {formatISTDateTime(h.created_at)}
                  </p>
                  {h.notes ? <p className="mt-0.5 text-foreground">{h.notes}</p> : null}
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <EditBookingModal
        booking={booking}
        open={editOpen}
        onOpenChange={setEditOpen}
        onSave={async (id, input) => {
          const res = await editBookingAsync(id, input);
          if (res.ok) setFeedback({ type: 'ok', text: 'Booking updated and builder notified.' });
          return res;
        }}
      />

      <CrmVerifyModal
        booking={booking}
        open={verifyOpen}
        onOpenChange={setVerifyOpen}
        onConfirm={(notes) => {
          void crmVerifyAsync(booking.id, notes).then((res) => {
            if (res.ok) {
              setFeedback({
                type: 'ok',
                text: 'Booking verified & confirmed. Unit marked booked and commission triggered.',
              });
            } else {
              setFeedback({ type: 'error', text: res.error ?? 'Failed to verify booking.' });
            }
          });
        }}
      />

      <CrmRejectModal
        booking={booking}
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        onConfirm={(reason) => {
          void rejectAsync(booking.id, reason).then((res) => {
            if (res.ok) {
              setFeedback({ type: 'ok', text: 'Booking rejected and unit released.' });
            } else {
              setFeedback({ type: 'error', text: res.error ?? 'Failed to reject booking.' });
            }
          });
        }}
      />

      <CancelBookingModal
        booking={booking}
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        onConfirm={(category, reason) => {
          void cancelBookingAsync(booking.id, category, reason).then((res) => {
            if (res.ok) {
              setFeedback({
                type: 'ok',
                text:
                  res.clawbackStatus === 'triggered'
                    ? 'Booking cancelled, unit released, and commission clawback triggered.'
                    : 'Booking cancelled and unit released.',
              });
            } else {
              setFeedback({ type: 'error', text: res.error ?? 'Failed to cancel booking.' });
            }
          });
        }}
      />
    </PageContainer>
  );
}
