export type BookingStatus =
  | 'pending'
  | 'builder_confirmed'
  | 'crm_verified'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'auto_cancelled';

export type UnitLockStatus = 'available' | 'on_hold' | 'booked' | 'sold' | 'blocked';

export type CancellationCategory =
  | 'customer_backed_out'
  | 'payment_failed'
  | 'found_other_property'
  | 'builder_issue'
  | 'price_disagreement'
  | 'other';

export type BookingDocType =
  | 'booking_form'
  | 'payment_receipt'
  | 'id_proof'
  | 'agreement'
  | 'other';

export type BookingActorType =
  | 'sales_exec'
  | 'builder'
  | 'city_admin'
  | 'super_admin'
  | 'system';

export interface BookingLeadOption {
  id: number;
  lead_code: string;
  customer_id: number;
  customer_code: string;
  customer_name: string;
  customer_mobile: string;
  customer_email: string;
  preferred_project_id: number | null;
  partner_id: number | null;
}

export interface BookingUnitOption {
  id: number;
  project_id: number;
  unit_number: string;
  floor: string;
  unit_type: string;
  area_sqft: number;
  price: number;
  status: UnitLockStatus;
}

export interface BookingDocument {
  id: number;
  doc_type: BookingDocType;
  file_name: string;
  file_url: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface BookingStatusHistoryEntry {
  id: string;
  from_status: BookingStatus | null;
  to_status: BookingStatus;
  actor_type: BookingActorType;
  changed_by: string;
  notes: string | null;
  created_at: string;
}

export interface BookingRecord {
  id: number;
  booking_code: string;
  booking_sequence: number;
  status: BookingStatus;
  booking_date: string;
  booking_amount: number;
  total_value: number;
  agreement_value: number;
  notes: string;
  customer: {
    id: number;
    customer_code: string;
    name: string;
    mobile: string;
    email: string;
  };
  project: {
    id: number;
    project_code: string;
    name: string;
    city: { id: number; name: string; state_code: string };
  };
  builder: {
    id: number;
    builder_code: string;
    name: string;
  };
  unit: {
    id: number;
    unit_number: string;
    floor: string;
    unit_type: string;
    area_sqft: number;
    price: number;
  };
  partner: {
    id: number;
    partner_code: string;
    name: string;
    referral_code: string;
  } | null;
  lead: { id: number; lead_code: string };
  sales_exec: { id: number; name: string };
  call_center_exec: { id: number; name: string } | null;
  builder_action_deadline: string;
  builder_reminder_count: number;
  builder_confirmed_at: string | null;
  builder_confirmed_by: string | null;
  builder_rejection_reason: string | null;
  crm_verified_at: string | null;
  crm_verified_by: string | null;
  crm_rejection_reason: string | null;
  confirmed_at: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_category: CancellationCategory | null;
  cancellation_reason: string | null;
  clawback_status: 'none' | 'triggered' | 'manual_review';
  commission_status: 'pending_booking_confirmation' | 'calculated' | 'reversed';
  commission_amount: number;
  documents: BookingDocument[];
  status_history: BookingStatusHistoryEntry[];
  created_at: string;
  updated_at: string;
}
