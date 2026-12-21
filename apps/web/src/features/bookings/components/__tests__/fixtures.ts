import type {
  BookingDocType,
  BookingLeadOption,
  BookingRecord,
  BookingUnitOption,
  CancellationCategory,
} from '../../types';

export const BOOKING_CITIES_CATALOG = [
  { id: 1, name: 'Jaipur', state_code: 'RJ' },
  { id: 2, name: 'Delhi', state_code: 'DL' },
];

export const BOOKING_BUILDERS_CATALOG = [
  { id: 1, builder_code: 'BLD0001', name: 'ABC Developers' },
  { id: 2, builder_code: 'BLD0002', name: 'XYZ Builders' },
];

export const BOOKING_PROJECTS_CATALOG = [
  {
    id: 25,
    project_code: 'PRJ0025',
    name: 'Green Valley Residency',
    city_id: 1,
    builder_id: 1,
  },
  {
    id: 26,
    project_code: 'PRJ0026',
    name: 'Skyline Towers',
    city_id: 2,
    builder_id: 2,
  },
];

export const BOOKING_PARTNERS_CATALOG = [
  {
    id: 10,
    partner_code: 'PART0001',
    name: 'Sharma Properties',
    referral_code: 'SHARMA01',
    city_ids: [1, 2],
  },
  {
    id: 11,
    partner_code: 'PART0002',
    name: 'Royal Realty',
    referral_code: 'ROYAL02',
    city_ids: [1],
  },
];

export const BOOKING_SALES_EXECS = [
  { id: 8, name: 'Amit Kumar' },
  { id: 9, name: 'Vikram Singh' },
];

export const BOOKING_CALL_CENTER_EXECS = [
  { id: 5, name: 'Priya Singh' },
  { id: 6, name: 'Neha Verma' },
];

export const BOOKING_LEADS_CATALOG: BookingLeadOption[] = [
  {
    id: 500,
    lead_code: 'LEAD0500',
    customer_id: 250,
    customer_code: 'CUST0250',
    customer_name: 'Rahul Sharma',
    customer_mobile: '9876543210',
    customer_email: 'rahul@example.com',
    preferred_project_id: 25,
    partner_id: 10,
  },
  {
    id: 501,
    lead_code: 'LEAD0501',
    customer_id: 251,
    customer_code: 'CUST0251',
    customer_name: 'Ananya Gupta',
    customer_mobile: '9811223344',
    customer_email: 'ananya@example.com',
    preferred_project_id: 25,
    partner_id: 11,
  },
  {
    id: 502,
    lead_code: 'LEAD0502',
    customer_id: 252,
    customer_code: 'CUST0252',
    customer_name: 'Karan Mehta',
    customer_mobile: '9822334455',
    customer_email: 'karan@example.com',
    preferred_project_id: 26,
    partner_id: null,
  },
];

export const INITIAL_BOOKING_UNITS: BookingUnitOption[] = [
  {
    id: 1001,
    project_id: 25,
    unit_number: 'A-101',
    floor: '1',
    unit_type: '2 BHK',
    area_sqft: 1000,
    price: 4500000,
    status: 'on_hold',
  },
  {
    id: 1002,
    project_id: 25,
    unit_number: 'A-102',
    floor: '1',
    unit_type: '3 BHK',
    area_sqft: 1400,
    price: 6500000,
    status: 'booked',
  },
  {
    id: 1003,
    project_id: 25,
    unit_number: 'A-103',
    floor: '1',
    unit_type: '2 BHK',
    area_sqft: 1020,
    price: 4600000,
    status: 'available',
  },
  {
    id: 1004,
    project_id: 25,
    unit_number: 'A-104',
    floor: '1',
    unit_type: '3 BHK',
    area_sqft: 1420,
    price: 6600000,
    status: 'available',
  },
  {
    id: 2001,
    project_id: 26,
    unit_number: 'B-205',
    floor: '2',
    unit_type: 'Office Suite',
    area_sqft: 1200,
    price: 9500000,
    status: 'on_hold',
  },
  {
    id: 2002,
    project_id: 26,
    unit_number: 'B-206',
    floor: '2',
    unit_type: 'Office Suite',
    area_sqft: 1250,
    price: 9800000,
    status: 'available',
  },
];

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

export const INITIAL_BOOKINGS: BookingRecord[] = [
  {
    id: 100,
    booking_code: 'BOOK-2026-0001',
    booking_sequence: 1,
    status: 'builder_confirmed',
    booking_date: '2026-12-19',
    booking_amount: 200000,
    total_value: 4500000,
    agreement_value: 4450000,
    notes: 'Customer visited builder office and paid token cheque.',
    customer: {
      id: 250,
      customer_code: 'CUST0250',
      name: 'Rahul Sharma',
      mobile: '9876543210',
      email: 'rahul@example.com',
    },
    project: {
      id: 25,
      project_code: 'PRJ0025',
      name: 'Green Valley Residency',
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
    },
    builder: { id: 1, builder_code: 'BLD0001', name: 'ABC Developers' },
    unit: {
      id: 1001,
      unit_number: 'A-101',
      floor: '1',
      unit_type: '2 BHK',
      area_sqft: 1000,
      price: 4500000,
    },
    partner: {
      id: 10,
      partner_code: 'PART0001',
      name: 'Sharma Properties',
      referral_code: 'SHARMA01',
    },
    lead: { id: 500, lead_code: 'LEAD0500' },
    sales_exec: { id: 8, name: 'Amit Kumar' },
    call_center_exec: { id: 5, name: 'Priya Singh' },
    builder_action_deadline: '2026-12-26T10:00:00Z',
    builder_reminder_count: 1,
    builder_confirmed_at: '2026-12-19T14:00:00Z',
    builder_confirmed_by: 'ABC Developers',
    builder_rejection_reason: null,
    crm_verified_at: null,
    crm_verified_by: null,
    crm_rejection_reason: null,
    confirmed_at: null,
    cancelled_at: null,
    cancelled_by: null,
    cancellation_category: null,
    cancellation_reason: null,
    clawback_status: 'none',
    commission_status: 'pending_booking_confirmation',
    commission_amount: 40050,
    documents: [
      {
        id: 50,
        doc_type: 'booking_form',
        file_name: 'booking_form_a101.pdf',
        file_url: '#doc-50',
        uploaded_by: 'Amit Kumar',
        uploaded_at: '2026-12-19T11:00:00Z',
      },
    ],
    status_history: [
      {
        id: 'bsh-1',
        from_status: null,
        to_status: 'pending',
        actor_type: 'sales_exec',
        changed_by: 'Amit Kumar',
        notes: 'Booking created and unit A-101 locked (on_hold)',
        created_at: '2026-12-19T10:00:00Z',
      },
      {
        id: 'bsh-2',
        from_status: 'pending',
        to_status: 'builder_confirmed',
        actor_type: 'builder',
        changed_by: 'ABC Developers',
        notes: 'Token amount verified at site office.',
        created_at: '2026-12-19T14:00:00Z',
      },
    ],
    created_at: '2026-12-19T10:00:00Z',
    updated_at: '2026-12-19T14:00:00Z',
  },
  {
    id: 101,
    booking_code: 'BOOK-2026-0002',
    booking_sequence: 2,
    status: 'pending',
    booking_date: '2026-12-20',
    booking_amount: 500000,
    total_value: 9500000,
    agreement_value: 9400000,
    notes: 'Direct walk-in booking; awaiting builder confirmation.',
    customer: {
      id: 252,
      customer_code: 'CUST0252',
      name: 'Karan Mehta',
      mobile: '9822334455',
      email: 'karan@example.com',
    },
    project: {
      id: 26,
      project_code: 'PRJ0026',
      name: 'Skyline Towers',
      city: { id: 2, name: 'Delhi', state_code: 'DL' },
    },
    builder: { id: 2, builder_code: 'BLD0002', name: 'XYZ Builders' },
    unit: {
      id: 2001,
      unit_number: 'B-205',
      floor: '2',
      unit_type: 'Office Suite',
      area_sqft: 1200,
      price: 9500000,
    },
    partner: null,
    lead: { id: 502, lead_code: 'LEAD0502' },
    sales_exec: { id: 9, name: 'Vikram Singh' },
    call_center_exec: null,
    builder_action_deadline: '2026-12-27T09:00:00Z',
    builder_reminder_count: 1,
    builder_confirmed_at: null,
    builder_confirmed_by: null,
    builder_rejection_reason: null,
    crm_verified_at: null,
    crm_verified_by: null,
    crm_rejection_reason: null,
    confirmed_at: null,
    cancelled_at: null,
    cancelled_by: null,
    cancellation_category: null,
    cancellation_reason: null,
    clawback_status: 'none',
    commission_status: 'pending_booking_confirmation',
    commission_amount: 0,
    documents: [],
    status_history: [
      {
        id: 'bsh-3',
        from_status: null,
        to_status: 'pending',
        actor_type: 'sales_exec',
        changed_by: 'Vikram Singh',
        notes: 'Booking created; builder reminder sent.',
        created_at: '2026-12-20T09:00:00Z',
      },
    ],
    created_at: '2026-12-20T09:00:00Z',
    updated_at: '2026-12-20T09:00:00Z',
  },
  {
    id: 102,
    booking_code: 'BOOK-2026-0003',
    booking_sequence: 3,
    status: 'confirmed',
    booking_date: '2026-12-10',
    booking_amount: 300000,
    total_value: 6500000,
    agreement_value: 6400000,
    notes: 'All KYC and payment receipts verified.',
    customer: {
      id: 251,
      customer_code: 'CUST0251',
      name: 'Ananya Gupta',
      mobile: '9811223344',
      email: 'ananya@example.com',
    },
    project: {
      id: 25,
      project_code: 'PRJ0025',
      name: 'Green Valley Residency',
      city: { id: 1, name: 'Jaipur', state_code: 'RJ' },
    },
    builder: { id: 1, builder_code: 'BLD0001', name: 'ABC Developers' },
    unit: {
      id: 1002,
      unit_number: 'A-102',
      floor: '1',
      unit_type: '3 BHK',
      area_sqft: 1400,
      price: 6500000,
    },
    partner: {
      id: 11,
      partner_code: 'PART0002',
      name: 'Royal Realty',
      referral_code: 'ROYAL02',
    },
    lead: { id: 501, lead_code: 'LEAD0501' },
    sales_exec: { id: 8, name: 'Amit Kumar' },
    call_center_exec: { id: 5, name: 'Priya Singh' },
    builder_action_deadline: '2026-12-17T10:00:00Z',
    builder_reminder_count: 1,
    builder_confirmed_at: '2026-12-10T15:00:00Z',
    builder_confirmed_by: 'ABC Developers',
    builder_rejection_reason: null,
    crm_verified_at: '2026-12-11T11:00:00Z',
    crm_verified_by: 'Rahul Sharma (City Admin)',
    crm_rejection_reason: null,
    confirmed_at: '2026-12-11T11:00:00Z',
    cancelled_at: null,
    cancelled_by: null,
    cancellation_category: null,
    cancellation_reason: null,
    clawback_status: 'none',
    commission_status: 'calculated',
    commission_amount: 64000,
    documents: [
      {
        id: 51,
        doc_type: 'payment_receipt',
        file_name: 'receipt_a102.pdf',
        file_url: '#doc-51',
        uploaded_by: 'Amit Kumar',
        uploaded_at: '2026-12-10T12:00:00Z',
      },
    ],
    status_history: [
      {
        id: 'bsh-4',
        from_status: null,
        to_status: 'pending',
        actor_type: 'sales_exec',
        changed_by: 'Amit Kumar',
        notes: 'Booking created',
        created_at: '2026-12-10T10:00:00Z',
      },
      {
        id: 'bsh-5',
        from_status: 'pending',
        to_status: 'builder_confirmed',
        actor_type: 'builder',
        changed_by: 'ABC Developers',
        notes: 'Builder confirmed',
        created_at: '2026-12-10T15:00:00Z',
      },
      {
        id: 'bsh-6',
        from_status: 'builder_confirmed',
        to_status: 'crm_verified',
        actor_type: 'city_admin',
        changed_by: 'Rahul Sharma (City Admin)',
        notes: 'CRM verified',
        created_at: '2026-12-11T11:00:00Z',
      },
      {
        id: 'bsh-7',
        from_status: 'crm_verified',
        to_status: 'confirmed',
        actor_type: 'system',
        changed_by: 'System',
        notes: 'Auto-confirmed; unit A-102 marked booked',
        created_at: '2026-12-11T11:00:00Z',
      },
    ],
    created_at: '2026-12-10T10:00:00Z',
    updated_at: '2026-12-11T11:00:00Z',
  },
];
