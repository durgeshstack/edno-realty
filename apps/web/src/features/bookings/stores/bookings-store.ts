import { create } from 'zustand';
import { ApiClientError } from '@/lib/api-client';
import { bookingsApi } from '../api/bookings-api';
import {
  BOOKING_BUILDERS_CATALOG,
  BOOKING_CALL_CENTER_EXECS,
  BOOKING_CITIES_CATALOG,
  BOOKING_LEADS_CATALOG,
  BOOKING_PARTNERS_CATALOG,
  BOOKING_PROJECTS_CATALOG,
  BOOKING_SALES_EXECS,
  CLAWBACK_WINDOW_DAYS,
  DEFAULT_BUILDER_ACTION_DAYS,
  INITIAL_BOOKINGS,
  INITIAL_BOOKING_UNITS,
  validateBookingReason,
} from '../data/mock-bookings-data';
import type {
  BookingActorType,
  BookingDocType,
  BookingRecord,
  BookingUnitOption,
  CancellationCategory,
} from '../types';

export interface BookingMutationResult {
  ok: boolean;
  error?: string;
  createdId?: number;
  clawbackStatus?: 'none' | 'triggered' | 'manual_review';
}

interface BookingsStoreState {
  bookings: BookingRecord[];
  units: BookingUnitOption[];
  isLoading: boolean;
  hasLoaded: boolean;
  error: string | null;
  isUnauthorized: boolean;

  // Live API-backed methods (persist in PostgreSQL)
  loadBookings: (force?: boolean) => Promise<void>;
  createBookingAsync: (input: {
    lead_id: number;
    project_id: number;
    unit_id: number;
    partner_id: number | null;
    booking_date: string;
    booking_amount: number;
    total_value: number;
    agreement_value: number;
    sales_exec_id: number | null;
    call_center_exec_id: number | null;
    notes: string;
  }) => Promise<BookingMutationResult>;
  editBookingAsync: (
    bookingId: number,
    input: {
      booking_amount: number;
      agreement_value: number;
      notes: string;
      call_center_exec_id: number | null;
    },
  ) => Promise<BookingMutationResult>;
  builderConfirmAsync: (bookingId: number, notes?: string) => Promise<BookingMutationResult>;
  crmVerifyAsync: (bookingId: number, notes?: string) => Promise<BookingMutationResult>;
  rejectAsync: (bookingId: number, reason: string) => Promise<BookingMutationResult>;
  cancelBookingAsync: (
    bookingId: number,
    category: CancellationCategory,
    reason: string,
  ) => Promise<BookingMutationResult>;
  uploadDocumentAsync: (
    bookingId: number,
    docType: BookingDocType,
    fileName: string,
  ) => Promise<BookingMutationResult>;
  deleteDocumentAsync: (bookingId: number, docId: number) => Promise<BookingMutationResult>;

  createBooking: (input: {
    lead_id: number;
    project_id: number;
    unit_id: number;
    partner_id: number | null;
    booking_date: string;
    booking_amount: number;
    total_value: number;
    agreement_value: number;
    sales_exec_id: number;
    call_center_exec_id: number | null;
    notes: string;
  }) => BookingMutationResult;

  editBooking: (
    bookingId: number,
    input: {
      booking_amount: number;
      agreement_value: number;
      notes: string;
      call_center_exec_id: number | null;
    },
    actorName: string,
  ) => BookingMutationResult;

  builderConfirm: (bookingId: number, notes?: string) => BookingMutationResult;
  builderReject: (bookingId: number, reason?: string) => BookingMutationResult;

  crmVerify: (
    bookingId: number,
    actor: { type: Extract<BookingActorType, 'city_admin' | 'super_admin'>; name: string },
    notes?: string,
  ) => BookingMutationResult;

  crmReject: (
    bookingId: number,
    reason: string,
    actor: { type: Extract<BookingActorType, 'city_admin' | 'super_admin'>; name: string },
  ) => BookingMutationResult;

  cancelBooking: (
    bookingId: number,
    category: CancellationCategory,
    reason: string,
    actor: { type: BookingActorType; name: string },
  ) => BookingMutationResult;

  uploadDocument: (
    bookingId: number,
    docType: BookingDocType,
    fileName: string,
    uploadedBy: string,
  ) => BookingMutationResult;

  deleteDocument: (bookingId: number, docId: number) => BookingMutationResult;

  resetDemoData: () => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

function getApiError(err: unknown): { message: string; isUnauthorized: boolean } {
  if (err instanceof ApiClientError) {
    return {
      message: err.status === 401 ? 'Please sign in as Super Admin to manage bookings.' : err.message,
      isUnauthorized: err.status === 401,
    };
  }
  return { message: err instanceof Error ? err.message : 'Request failed.', isUnauthorized: false };
}

export const useBookingsStore = create<BookingsStoreState>((set, get) => ({
  bookings: INITIAL_BOOKINGS,
  units: INITIAL_BOOKING_UNITS,
  isLoading: false,
  hasLoaded: false,
  error: null,
  isUnauthorized: false,

  loadBookings: async (force = false) => {
    const state = get();
    if (state.isLoading) return;
    if (!force && state.hasLoaded && !state.error) return;
    set({ isLoading: true, error: null, isUnauthorized: false });
    try {
      const data = await bookingsApi.list();
      set({
        bookings: data.bookings,
        units: data.units,
        isLoading: false,
        hasLoaded: true,
        error: null,
        isUnauthorized: false,
      });
    } catch (err) {
      const parsed = getApiError(err);
      set({ isLoading: false, hasLoaded: false, error: parsed.message, isUnauthorized: parsed.isUnauthorized });
    }
  },

  createBookingAsync: async (input) => {
    try {
      const created = await bookingsApi.create(input);
      await get().loadBookings(true);
      return { ok: true, createdId: created.id };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  editBookingAsync: async (bookingId, input) => {
    try {
      await bookingsApi.edit(bookingId, input);
      await get().loadBookings(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  builderConfirmAsync: async (bookingId, notes) => {
    try {
      await bookingsApi.builderConfirm(bookingId, notes);
      await get().loadBookings(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  crmVerifyAsync: async (bookingId, notes) => {
    try {
      await bookingsApi.crmVerify(bookingId, notes);
      await get().loadBookings(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  rejectAsync: async (bookingId, reason) => {
    try {
      await bookingsApi.reject(bookingId, reason);
      await get().loadBookings(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  cancelBookingAsync: async (bookingId, category, reason) => {
    try {
      await bookingsApi.cancel(bookingId, category, reason);
      await get().loadBookings(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  uploadDocumentAsync: async (bookingId, docType, fileName) => {
    try {
      await bookingsApi.uploadDocument(bookingId, docType, fileName);
      await get().loadBookings(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  deleteDocumentAsync: async (bookingId, docId) => {
    try {
      await bookingsApi.deleteDocument(bookingId, docId);
      await get().loadBookings(true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getApiError(err).message };
    }
  },

  createBooking: (input) => {
    const { bookings, units } = get();
    const lead = BOOKING_LEADS_CATALOG.find((l) => l.id === input.lead_id);
    if (!lead) return { ok: false, error: 'Lead not found.' };

    const project = BOOKING_PROJECTS_CATALOG.find((p) => p.id === input.project_id);
    if (!project) return { ok: false, error: 'Project not found.' };

    const unit = units.find((u) => u.id === input.unit_id && u.project_id === project.id);
    if (!unit) return { ok: false, error: 'Unit not found in selected project.' };

    if (unit.status !== 'available' && unit.status !== 'on_hold') {
      return { ok: false, error: `Unit ${unit.unit_number} is not available (${unit.status}).` };
    }

    const activeOnUnit = bookings.find(
      (b) =>
        b.unit.id === unit.id &&
        ['pending', 'builder_confirmed', 'crm_verified', 'confirmed'].includes(b.status),
    );
    if (activeOnUnit) {
      return { ok: false, error: `Unit ${unit.unit_number} already has an active booking (${activeOnUnit.booking_code}).` };
    }

    if (input.booking_amount <= 0 || input.total_value <= 0 || input.agreement_value <= 0) {
      return { ok: false, error: 'Booking amount, total value, and agreement value must be > 0.' };
    }

    const partner = input.partner_id
      ? BOOKING_PARTNERS_CATALOG.find((p) => p.id === input.partner_id) ?? null
      : null;
    if (partner && !partner.city_ids.includes(project.city_id)) {
      return { ok: false, error: 'Selected partner is not mapped to this project city.' };
    }

    const city = BOOKING_CITIES_CATALOG.find((c) => c.id === project.city_id)!;
    const builder = BOOKING_BUILDERS_CATALOG.find((b) => b.id === project.builder_id)!;
    const salesExec = BOOKING_SALES_EXECS.find((s) => s.id === input.sales_exec_id);
    if (!salesExec) return { ok: false, error: 'Sales Executive is required.' };

    const callCenterExec = input.call_center_exec_id
      ? BOOKING_CALL_CENTER_EXECS.find((c) => c.id === input.call_center_exec_id) ?? null
      : null;

    const nextId = bookings.reduce((m, b) => Math.max(m, b.id), 99) + 1;
    const nextSeq = bookings.reduce((m, b) => Math.max(m, b.booking_sequence), 0) + 1;
    const year = new Date().getFullYear();
    const booking_code = `BOOK-${year}-${String(nextSeq).padStart(4, '0')}`;
    const timestamp = nowIso();
    const deadline = new Date(
      Date.now() + DEFAULT_BUILDER_ACTION_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();

    const newBooking: BookingRecord = {
      id: nextId,
      booking_code,
      booking_sequence: nextSeq,
      status: 'pending',
      booking_date: input.booking_date,
      booking_amount: input.booking_amount,
      total_value: input.total_value,
      agreement_value: input.agreement_value,
      notes: input.notes.trim(),
      customer: {
        id: lead.customer_id,
        customer_code: lead.customer_code,
        name: lead.customer_name,
        mobile: lead.customer_mobile,
        email: lead.customer_email,
      },
      project: {
        id: project.id,
        project_code: project.project_code,
        name: project.name,
        city,
      },
      builder,
      unit: {
        id: unit.id,
        unit_number: unit.unit_number,
        floor: unit.floor,
        unit_type: unit.unit_type,
        area_sqft: unit.area_sqft,
        price: unit.price,
      },
      partner: partner
        ? {
            id: partner.id,
            partner_code: partner.partner_code,
            name: partner.name,
            referral_code: partner.referral_code,
          }
        : null,
      lead: { id: lead.id, lead_code: lead.lead_code },
      sales_exec: salesExec,
      call_center_exec: callCenterExec,
      builder_action_deadline: deadline,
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
      commission_amount: partner ? Math.round(input.agreement_value * 0.009) : 0,
      documents: [],
      status_history: [
        {
          id: `bsh-${Date.now()}`,
          from_status: null,
          to_status: 'pending',
          actor_type: 'sales_exec',
          changed_by: salesExec.name,
          notes: `Booking created (${booking_code}); unit ${unit.unit_number} locked on_hold.`,
          created_at: timestamp,
        },
      ],
      created_at: timestamp,
      updated_at: timestamp,
    };

    set({
      bookings: [newBooking, ...bookings],
      units: units.map((u) => (u.id === unit.id ? { ...u, status: 'on_hold' } : u)),
    });

    return { ok: true, createdId: nextId };
  },

  editBooking: (bookingId, input, actorName) => {
    const { bookings } = get();
    const target = bookings.find((b) => b.id === bookingId);
    if (!target) return { ok: false, error: 'Booking not found.' };
    if (target.status !== 'pending') {
      return { ok: false, error: `Booking can only be edited while pending (current: ${target.status}).` };
    }
    if (input.booking_amount <= 0 || input.agreement_value <= 0) {
      return { ok: false, error: 'Amounts must be greater than 0.' };
    }
    if (input.agreement_value > target.total_value) {
      return { ok: false, error: 'Agreement value cannot exceed total value.' };
    }

    const callCenterExec = input.call_center_exec_id
      ? BOOKING_CALL_CENTER_EXECS.find((c) => c.id === input.call_center_exec_id) ?? null
      : null;
    const timestamp = nowIso();

    set({
      bookings: bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              booking_amount: input.booking_amount,
              agreement_value: input.agreement_value,
              notes: input.notes.trim(),
              call_center_exec: callCenterExec,
              updated_at: timestamp,
              status_history: [
                ...b.status_history,
                {
                  id: `bsh-${Date.now()}`,
                  from_status: 'pending',
                  to_status: 'pending',
                  actor_type: 'sales_exec',
                  changed_by: actorName,
                  notes: 'Booking amounts/notes updated while pending; builder notified.',
                  created_at: timestamp,
                },
              ],
            }
          : b,
      ),
    });
    return { ok: true };
  },

  builderConfirm: (bookingId, notes) => {
    const { bookings } = get();
    const target = bookings.find((b) => b.id === bookingId);
    if (!target) return { ok: false, error: 'Booking not found.' };
    if (target.status !== 'pending') {
      return { ok: false, error: 'Only pending bookings can be confirmed by builder.' };
    }
    const timestamp = nowIso();
    set({
      bookings: bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'builder_confirmed',
              builder_confirmed_at: timestamp,
              builder_confirmed_by: b.builder.name,
              updated_at: timestamp,
              status_history: [
                ...b.status_history,
                {
                  id: `bsh-${Date.now()}`,
                  from_status: 'pending',
                  to_status: 'builder_confirmed',
                  actor_type: 'builder',
                  changed_by: b.builder.name,
                  notes: notes?.trim() || 'Builder confirmed booking.',
                  created_at: timestamp,
                },
              ],
            }
          : b,
      ),
    });
    return { ok: true };
  },

  builderReject: (bookingId, reason) => {
    const { bookings, units } = get();
    const target = bookings.find((b) => b.id === bookingId);
    if (!target) return { ok: false, error: 'Booking not found.' };
    if (target.status !== 'pending') {
      return { ok: false, error: 'Only pending bookings can be rejected by builder.' };
    }
    const timestamp = nowIso();
    set({
      bookings: bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'rejected',
              builder_rejection_reason: reason?.trim() || null,
              updated_at: timestamp,
              status_history: [
                ...b.status_history,
                {
                  id: `bsh-${Date.now()}`,
                  from_status: 'pending',
                  to_status: 'rejected',
                  actor_type: 'builder',
                  changed_by: b.builder.name,
                  notes: reason?.trim() || 'Rejected by builder.',
                  created_at: timestamp,
                },
              ],
            }
          : b,
      ),
      units: units.map((u) => (u.id === target.unit.id ? { ...u, status: 'available' } : u)),
    });
    return { ok: true };
  },

  crmVerify: (bookingId, actor, notes) => {
    const { bookings, units } = get();
    const target = bookings.find((b) => b.id === bookingId);
    if (!target) return { ok: false, error: 'Booking not found.' };
    if (target.status !== 'builder_confirmed') {
      return { ok: false, error: 'CRM verification requires builder confirmation first.' };
    }
    const timestamp = nowIso();
    set({
      bookings: bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'confirmed',
              crm_verified_at: timestamp,
              crm_verified_by: actor.name,
              confirmed_at: timestamp,
              commission_status: b.partner ? 'calculated' : b.commission_status,
              updated_at: timestamp,
              status_history: [
                ...b.status_history,
                {
                  id: `bsh-${Date.now()}-1`,
                  from_status: 'builder_confirmed',
                  to_status: 'crm_verified',
                  actor_type: actor.type,
                  changed_by: actor.name,
                  notes: notes?.trim() || 'CRM data check verified.',
                  created_at: timestamp,
                },
                {
                  id: `bsh-${Date.now()}-2`,
                  from_status: 'crm_verified',
                  to_status: 'confirmed',
                  actor_type: 'system',
                  changed_by: 'System',
                  notes: `Auto-confirmed; unit ${b.unit.unit_number} locked as booked.`,
                  created_at: timestamp,
                },
              ],
            }
          : b,
      ),
      units: units.map((u) => (u.id === target.unit.id ? { ...u, status: 'booked' } : u)),
    });
    return { ok: true };
  },

  crmReject: (bookingId, reason, actor) => {
    const { bookings, units } = get();
    const target = bookings.find((b) => b.id === bookingId);
    if (!target) return { ok: false, error: 'Booking not found.' };
    if (target.status !== 'builder_confirmed') {
      return { ok: false, error: 'Only builder-confirmed bookings can be rejected by CRM.' };
    }
    const reasonErr = validateBookingReason(reason);
    if (reasonErr) return { ok: false, error: reasonErr };

    const timestamp = nowIso();
    const trimmed = reason.trim();
    set({
      bookings: bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'rejected',
              crm_rejection_reason: trimmed,
              updated_at: timestamp,
              status_history: [
                ...b.status_history,
                {
                  id: `bsh-${Date.now()}`,
                  from_status: 'builder_confirmed',
                  to_status: 'rejected',
                  actor_type: actor.type,
                  changed_by: actor.name,
                  notes: trimmed,
                  created_at: timestamp,
                },
              ],
            }
          : b,
      ),
      units: units.map((u) => (u.id === target.unit.id ? { ...u, status: 'available' } : u)),
    });
    return { ok: true };
  },

  cancelBooking: (bookingId, category, reason, actor) => {
    const { bookings, units } = get();
    const target = bookings.find((b) => b.id === bookingId);
    if (!target) return { ok: false, error: 'Booking not found.' };
    if (!['pending', 'builder_confirmed', 'crm_verified', 'confirmed'].includes(target.status)) {
      return { ok: false, error: 'This booking cannot be cancelled in its current state.' };
    }
    const reasonErr = validateBookingReason(reason);
    if (reasonErr) return { ok: false, error: reasonErr };

    const timestamp = nowIso();
    let clawbackStatus: 'none' | 'triggered' | 'manual_review' = 'none';
    if (target.status === 'confirmed' && target.confirmed_at) {
      const daysSinceConfirm = Math.floor(
        (Date.now() - new Date(target.confirmed_at).getTime()) / (1000 * 60 * 60 * 24),
      );
      clawbackStatus = daysSinceConfirm <= CLAWBACK_WINDOW_DAYS ? 'triggered' : 'manual_review';
    }

    set({
      bookings: bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'cancelled',
              cancelled_at: timestamp,
              cancelled_by: actor.name,
              cancellation_category: category,
              cancellation_reason: reason.trim(),
              clawback_status: clawbackStatus,
              commission_status:
                clawbackStatus === 'triggered' ? 'reversed' : b.commission_status,
              updated_at: timestamp,
              status_history: [
                ...b.status_history,
                {
                  id: `bsh-${Date.now()}`,
                  from_status: b.status,
                  to_status: 'cancelled',
                  actor_type: actor.type,
                  changed_by: actor.name,
                  notes: `[${category}] ${reason.trim()}`,
                  created_at: timestamp,
                },
              ],
            }
          : b,
      ),
      units: units.map((u) => (u.id === target.unit.id ? { ...u, status: 'available' } : u)),
    });
    return { ok: true, clawbackStatus };
  },

  uploadDocument: (bookingId, docType, fileName, uploadedBy) => {
    const { bookings } = get();
    const target = bookings.find((b) => b.id === bookingId);
    if (!target) return { ok: false, error: 'Booking not found.' };
    if (!fileName.trim()) return { ok: false, error: 'Select a file to upload.' };

    const timestamp = nowIso();
    const nextDocId =
      target.documents.reduce((m, d) => Math.max(m, d.id), 49) + 1;
    set({
      bookings: bookings.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              documents: [
                ...b.documents,
                {
                  id: nextDocId,
                  doc_type: docType,
                  file_name: fileName.trim(),
                  file_url: `#doc-${nextDocId}`,
                  uploaded_by: uploadedBy,
                  uploaded_at: timestamp,
                },
              ],
              updated_at: timestamp,
            }
          : b,
      ),
    });
    return { ok: true };
  },

  deleteDocument: (bookingId, docId) => {
    const { bookings } = get();
    const target = bookings.find((b) => b.id === bookingId);
    if (!target) return { ok: false, error: 'Booking not found.' };
    set({
      bookings: bookings.map((b) =>
        b.id === bookingId
          ? { ...b, documents: b.documents.filter((d) => d.id !== docId) }
          : b,
      ),
    });
    return { ok: true };
  },

  resetDemoData: () => {
    set({
      bookings: INITIAL_BOOKINGS,
      units: INITIAL_BOOKING_UNITS,
    });
  },
}));
