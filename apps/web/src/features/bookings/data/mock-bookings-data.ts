import type {
  BookingDocType,
  BookingLeadOption,
  BookingRecord,
  BookingUnitOption,
  CancellationCategory,
} from '../types';

export const BOOKING_CITIES_CATALOG: Array<{ id: number; name: string; state_code: string }> = [];

export const BOOKING_BUILDERS_CATALOG: Array<{ id: number; builder_code: string; name: string }> = [];

export const BOOKING_PROJECTS_CATALOG: Array<{ id: number; project_code: string; name: string; city_id: number; builder_id: number }> = [];

export const BOOKING_PARTNERS_CATALOG: Array<{
  id: number;
  partner_code: string;
  name: string;
  referral_code: string;
  city_ids: number[];
}> = [];

export const BOOKING_SALES_EXECS: Array<{ id: number; name: string }> = [];

export const BOOKING_CALL_CENTER_EXECS: Array<{ id: number; name: string }> = [];

export const BOOKING_LEADS_CATALOG: BookingLeadOption[] = [];

export const INITIAL_BOOKING_UNITS: BookingUnitOption[] = [];

export const CANCELLATION_CATEGORY_OPTIONS: Array<{
  value: CancellationCategory;
  label: string;
}> = [
  { value: 'customer_backed_out', label: 'Customer backed out' },
  { value: 'payment_failed', label: 'Payment failed' },
  { value: 'found_other_property', label: 'Found other property' },
  { value: 'builder_issue', label: 'Builder issue' },
  { value: 'price_disagreement', label: 'Price disagreement' },
  { value: 'other', label: 'Other' },
];

export const BOOKING_DOC_TYPE_OPTIONS: Array<{ value: BookingDocType; label: string }> = [
  { value: 'booking_form', label: 'Booking Form' },
  { value: 'payment_receipt', label: 'Payment Receipt' },
  { value: 'id_proof', label: 'ID Proof' },
  { value: 'agreement', label: 'Agreement' },
  { value: 'other', label: 'Other' },
];

export const MIN_BOOKING_REASON_LEN = 10;
export const MAX_BOOKING_REASON_LEN = 500;
export const DEFAULT_BUILDER_ACTION_DAYS = 7;
export const CLAWBACK_WINDOW_DAYS = 30;

export function validateBookingReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < MIN_BOOKING_REASON_LEN) {
    return `Reason must be at least ${MIN_BOOKING_REASON_LEN} characters.`;
  }
  if (trimmed.length > MAX_BOOKING_REASON_LEN) {
    return `Reason must not exceed ${MAX_BOOKING_REASON_LEN} characters.`;
  }
  return null;
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatISTDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))} IST`;
  } catch {
    return iso;
  }
}

export function daysUntilDeadline(deadlineIso: string): number {
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export const INITIAL_BOOKINGS: BookingRecord[] = [];
