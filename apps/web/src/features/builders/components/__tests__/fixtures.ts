import type { BuilderAuditLog, BuilderRecord, BuilderType } from '../../types';

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export const ACTIVE_CITIES_LIST = [
  { id: 1, name: 'Jaipur', state_code: 'RJ' },
  { id: 2, name: 'Delhi', state_code: 'DL' },
  { id: 3, name: 'Ahmedabad', state_code: 'GJ' },
  { id: 4, name: 'Pune', state_code: 'MH' },
  { id: 5, name: 'Mumbai', state_code: 'MH' },
  { id: 6, name: 'Surat', state_code: 'GJ' },
  { id: 7, name: 'Bengaluru', state_code: 'KA' },
];

export function isValidGSTIN(value: string): boolean {
  return GSTIN_REGEX.test(value.trim().toUpperCase());
}

export function isValidPAN(value: string): boolean {
  return PAN_REGEX.test(value.trim().toUpperCase());
}

export function formatBuilderType(type: BuilderType): string {
  switch (type) {
    case 'international':
      return 'International';
    case 'national':
      return 'National';
    case 'regional':
      return 'Regional';
    case 'local':
      return 'Local';
  }
}

export function formatISTDateTime(iso: string): string {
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

export function formatRelativeLogin(iso: string | null): string {
  if (!iso) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export const INITIAL_BUILDERS: BuilderRecord[] = [
  {
    id: 1,
    builder_code: 'BLD0001',
    name: 'ABC Developers',
    type: 'national',
    gstin: '08AAACA1234A1Z5',
    pan: 'AAACA1234A',
    rera_number: 'RJ/RERA/2026/001',
    authorized_contact: 'Mr. Sharma',
    contact_mobile: '9876543210',
    contact_email: 'info@abcdev.com',
    login_email: 'sharma@abcdev.com',
    agreement_document_name: 'abc_developers_agreement_2026.pdf',
    agreement_signed_at: '2026-10-05T10:00:00Z',
    cities: [
      { id: 1, name: 'Jaipur', state_code: 'RJ', status: 'active', published_projects: 2 },
      { id: 2, name: 'Delhi', state_code: 'DL', status: 'active', published_projects: 0 },
    ],
    projects: [
      { id: 101, name: 'Green Valley Residency', city_id: 1, city_name: 'Jaipur', status: 'published' },
      { id: 102, name: 'Skyline Towers', city_id: 1, city_name: 'Jaipur', status: 'published' },
      { id: 103, name: 'Sunrise Villas', city_id: 2, city_name: 'Delhi', status: 'draft' },
    ],
    active_bookings_count: 3,
    status: 'active',
    twofa_enabled: true,
    email_verified_at: '2026-10-02T11:00:00Z',
    last_login_at: '2026-12-20T09:00:00Z',
    last_login_ip: '103.21.44.50',
    onboarded_by: 'Super Admin',
    created_at: '2026-10-01T10:00:00Z',
    updated_at: '2026-12-20T09:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-10-01T10:00:00Z',
      expires_at: '2026-10-03T10:00:00Z',
      completed_at: '2026-10-02T11:00:00Z',
      resends: 0,
      invite_token: 'bld-1-used',
    },
    active_sessions: [
      {
        id: 'bs-1',
        device: 'Chrome on Windows',
        ip_address: '103.21.44.50',
        last_active_at: '2026-12-20T09:45:00Z',
      },
    ],
  },
  {
    id: 2,
    builder_code: 'BLD0002',
    name: 'Shivalik Group',
    type: 'regional',
    gstin: '24AABCS1234B1Z8',
    pan: 'AABCS1234B',
    rera_number: 'GJ/RERA/2026/088',
    authorized_contact: 'Ankit Shah',
    contact_mobile: '9876543222',
    contact_email: 'contact@shivalik.in',
    login_email: 'ankit@shivalik.in',
    agreement_document_name: null,
    agreement_signed_at: null,
    cities: [
      { id: 3, name: 'Ahmedabad', state_code: 'GJ', status: 'active', published_projects: 1 },
      { id: 6, name: 'Surat', state_code: 'GJ', status: 'active', published_projects: 0 },
    ],
    projects: [
      { id: 104, name: 'Shivalik Harmony', city_id: 3, city_name: 'Ahmedabad', status: 'published' },
    ],
    active_bookings_count: 0,
    status: 'active',
    twofa_enabled: true,
    email_verified_at: '2026-10-12T10:30:00Z',
    last_login_at: '2026-12-19T14:00:00Z',
    last_login_ip: '117.198.20.11',
    onboarded_by: 'Super Admin',
    created_at: '2026-10-11T09:00:00Z',
    updated_at: '2026-12-19T14:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-10-11T09:00:00Z',
      expires_at: '2026-10-13T09:00:00Z',
      completed_at: '2026-10-12T10:30:00Z',
      resends: 0,
      invite_token: 'bld-2-used',
    },
    active_sessions: [],
  },
  {
    id: 3,
    builder_code: 'BLD0003',
    name: 'XYZ Builders',
    type: 'local',
    gstin: '08AAACX5678C1Z2',
    pan: 'AAACX5678C',
    rera_number: '',
    authorized_contact: 'Suresh Gupta',
    contact_mobile: '9876543233',
    contact_email: 'suresh@xyzbuilders.in',
    login_email: 'suresh@xyzbuilders.in',
    agreement_document_name: null,
    agreement_signed_at: null,
    cities: [{ id: 1, name: 'Jaipur', state_code: 'RJ', status: 'active', published_projects: 0 }],
    projects: [],
    active_bookings_count: 0,
    status: 'pending_setup',
    twofa_enabled: false,
    email_verified_at: null,
    last_login_at: null,
    last_login_ip: null,
    onboarded_by: 'Super Admin',
    created_at: '2026-12-19T11:00:00Z',
    updated_at: '2026-12-19T11:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-12-19T11:00:00Z',
      expires_at: '2026-12-21T11:00:00Z',
      completed_at: null,
      resends: 0,
      invite_token: 'demo-builder-invite',
    },
    active_sessions: [],
  },
  {
    id: 4,
    builder_code: 'BLD0004',
    name: 'Metro Infra',
    type: 'local',
    gstin: '27AAACM9988D1Z1',
    pan: 'AAACM9988D',
    rera_number: 'MH/RERA/2026/210',
    authorized_contact: 'Ramesh Rao',
    contact_mobile: '9876543244',
    contact_email: 'ramesh@metroinfra.in',
    login_email: 'ramesh@metroinfra.in',
    agreement_document_name: null,
    agreement_signed_at: null,
    cities: [],
    projects: [],
    active_bookings_count: 0,
    status: 'deactivated',
    twofa_enabled: true,
    email_verified_at: '2026-09-10T10:00:00Z',
    last_login_at: '2026-10-15T10:00:00Z',
    last_login_ip: '27.60.15.90',
    onboarded_by: 'Super Admin',
    created_at: '2026-09-09T10:00:00Z',
    updated_at: '2026-11-01T10:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-09-09T10:00:00Z',
      expires_at: '2026-09-11T10:00:00Z',
      completed_at: '2026-09-10T10:00:00Z',
      resends: 0,
      invite_token: 'bld-4-used',
    },
    active_sessions: [],
  },
  {
    id: 5,
    builder_code: 'BLD0005',
    name: 'Legacy Estates',
    type: 'local',
    gstin: '29AAACL1122E1Z4',
    pan: 'AAACL1122E',
    rera_number: '',
    authorized_contact: 'Mohan Das',
    contact_mobile: '9876543255',
    contact_email: 'mohan@legacyestates.in',
    login_email: 'mohan@legacyestates.in',
    agreement_document_name: null,
    agreement_signed_at: null,
    cities: [],
    projects: [],
    active_bookings_count: 0,
    status: 'deleted',
    twofa_enabled: false,
    email_verified_at: null,
    last_login_at: null,
    last_login_ip: null,
    onboarded_by: 'Super Admin',
    created_at: '2026-08-01T10:00:00Z',
    updated_at: '2026-09-01T10:00:00Z',
    deleted_at: '2026-09-01T10:00:00Z',
    invite_status: {
      sent_at: '2026-08-01T10:00:00Z',
      expires_at: '2026-08-03T10:00:00Z',
      completed_at: null,
      resends: 0,
      invite_token: 'bld-5-used',
    },
    active_sessions: [],
  },
];

export const INITIAL_BUILDER_AUDIT_LOGS: BuilderAuditLog[] = [
  {
    id: 'bld-log-1',
    builder_id: 1,
    action: 'agreement_uploaded',
    summary: 'Agreement uploaded: abc_developers_agreement_2026.pdf',
    actor: 'Super Admin',
    timestamp: '2026-10-05T10:00:00Z',
  },
  {
    id: 'bld-log-2',
    builder_id: 1,
    action: 'invite_completed',
    summary: 'Completed password + mandatory 2FA setup',
    actor: 'ABC Developers',
    timestamp: '2026-10-02T11:00:00Z',
  },
  {
    id: 'bld-log-3',
    builder_id: 3,
    action: 'invite_sent',
    summary: 'Invite sent to suresh@xyzbuilders.in (expires in 48h)',
    actor: 'Super Admin',
    timestamp: '2026-12-19T11:00:00Z',
  },
];
