import type { PartnerAuditLog, PartnerRecord, PendingPartnerRequest } from '../../types';

export const PARTNER_CITIES_CATALOG = [
  { id: 1, name: 'Jaipur', state_code: 'RJ' },
  { id: 2, name: 'Delhi', state_code: 'DL' },
  { id: 3, name: 'Ahmedabad', state_code: 'GJ' },
  { id: 4, name: 'Pune', state_code: 'MH' },
  { id: 5, name: 'Mumbai', state_code: 'MH' },
  { id: 6, name: 'Lucknow', state_code: 'UP' },
];

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const REFERRAL_CODE_REGEX = /^[A-Z0-9]{6,12}$/;

export function isValidPAN(value: string): boolean {
  return PAN_REGEX.test(value.trim().toUpperCase());
}

export function isValidIFSC(value: string): boolean {
  return IFSC_REGEX.test(value.trim().toUpperCase());
}

export function isValidReferralCode(value: string): boolean {
  return REFERRAL_CODE_REGEX.test(value.trim().toUpperCase());
}

export function generateReferralCode(name: string, id: number): string {
  const clean = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'EDNO';
  return `${clean}${String(id).padStart(2, '0')}`.slice(0, 12);
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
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

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export const INITIAL_PENDING_PARTNERS: PendingPartnerRequest[] = [
  {
    id: 101,
    reference_code: 'REQ-2026-0005',
    name: 'Rajesh Kumar',
    email: 'rajesh.sharma@example.com',
    email_verified: true,
    mobile: '9876501122',
    category: 'professional',
    business_name: 'Sharma Properties',
    gstin: '08AAACA1234A1Z5',
    business_address: '123, MG Road, Jaipur',
    rera_agent_number: 'RJ/RERA/AG/2026/001',
    pan: 'AAACA1234A',
    kyc_docs: [
      { key: 'pan', label: 'PAN Card', file_name: 'pan_card_rajesh.jpg', uploaded: true },
      { key: 'aadhaar', label: 'Aadhaar / ID Proof', file_name: 'aadhaar_rajesh.pdf', uploaded: true },
      { key: 'business_proof', label: 'Business Proof (GST)', file_name: 'gst_cert.pdf', uploaded: true },
      { key: 'rera_cert', label: 'RERA Agent Cert', file_name: 'rera_cert.pdf', uploaded: true },
    ],
    bank: {
      account_name: 'Rajesh Kumar',
      account_number: '1234567890',
      ifsc: 'HDFC0001234',
      bank_name: 'HDFC Bank',
    },
    city_preferences: [1, 2],
    internal_notes: '',
    status: 'pending',
    submitted_at: '2026-12-20T08:00:00Z',
  },
  {
    id: 102,
    reference_code: 'REQ-2026-0006',
    name: 'Sunita Devi',
    email: 'sunita.devi@example.com',
    email_verified: true,
    mobile: '9876502233',
    category: 'individual',
    business_name: '',
    gstin: '',
    business_address: '',
    rera_agent_number: '',
    pan: 'BBBCB5678B',
    kyc_docs: [
      { key: 'pan', label: 'PAN Card', file_name: 'pan_sunita.jpg', uploaded: true },
      { key: 'aadhaar', label: 'Aadhaar / ID Proof', file_name: 'aadhaar_sunita.jpg', uploaded: true },
    ],
    bank: {
      account_name: 'Sunita Devi',
      account_number: '9876543210',
      ifsc: 'ICIC0000456',
      bank_name: 'ICICI Bank',
    },
    city_preferences: [3],
    internal_notes: '',
    status: 'pending',
    submitted_at: '2026-12-19T09:30:00Z',
  },
];

export const INITIAL_PARTNERS: PartnerRecord[] = [
  {
    id: 1,
    partner_code: 'PART0001',
    referral_code: 'ROYAL01',
    name: 'Royal Realty',
    email: 'owner@royalrealty.in',
    mobile: '9876543201',
    category: 'professional',
    business_name: 'Royal Realty Advisors',
    gstin: '08AAACR1234A1Z9',
    business_address: '45, Vaishali Nagar, Jaipur',
    rera_agent_number: 'RJ/RERA/AG/2025/112',
    pan: 'AAACR1234A',
    bank: {
      account_name: 'Royal Realty Advisors',
      account_number: '502000123456',
      ifsc: 'HDFC0000123',
      bank_name: 'HDFC Bank',
    },
    cities: [
      { id: 1, name: 'Jaipur', state_code: 'RJ', status: 'active', active_leads: 8 },
      { id: 2, name: 'Delhi', state_code: 'DL', status: 'active', active_leads: 0 },
    ],
    status: 'active',
    twofa_enabled: false,
    total_leads: 15,
    bookings_count: 3,
    commission_total: 180000,
    commission_paid: 100000,
    payouts_count: 2,
    invite_token: 'partner-1-used',
    invite_resends: 0,
    last_login_at: '2026-12-20T09:15:00Z',
    last_login_ip: '103.21.44.71',
    approved_by: 'Super Admin',
    approved_at: '2026-10-05T10:00:00Z',
    created_at: '2026-10-05T10:00:00Z',
    updated_at: '2026-12-20T09:15:00Z',
    deleted_at: null,
    active_sessions: [
      {
        id: 'ps-1',
        device: 'Chrome on Windows',
        ip_address: '103.21.44.71',
        last_active_at: '2026-12-20T10:00:00Z',
      },
    ],
  },
  {
    id: 2,
    partner_code: 'PART0002',
    referral_code: 'ANIL02',
    name: 'Anil Kapoor',
    email: 'anil.kapoor@example.com',
    mobile: '9876543202',
    category: 'individual',
    business_name: '',
    gstin: '',
    business_address: '',
    rera_agent_number: '',
    pan: 'AAACK5566B',
    bank: {
      account_name: 'Anil Kapoor',
      account_number: '309900112233',
      ifsc: 'SBIN0001234',
      bank_name: 'State Bank of India',
    },
    cities: [{ id: 3, name: 'Ahmedabad', state_code: 'GJ', status: 'active', active_leads: 0 }],
    status: 'active',
    twofa_enabled: true,
    total_leads: 0,
    bookings_count: 0,
    commission_total: 0,
    commission_paid: 0,
    payouts_count: 0,
    invite_token: 'partner-2-used',
    invite_resends: 0,
    last_login_at: '2026-12-18T12:00:00Z',
    last_login_ip: '117.198.20.77',
    approved_by: 'Super Admin',
    approved_at: '2026-11-10T10:00:00Z',
    created_at: '2026-11-10T10:00:00Z',
    updated_at: '2026-12-18T12:00:00Z',
    deleted_at: null,
    active_sessions: [],
  },
  {
    id: 3,
    partner_code: 'PART0003',
    referral_code: 'HORIZO03',
    name: 'Horizon Homes',
    email: 'info@horizonhomes.in',
    mobile: '9876543203',
    category: 'professional',
    business_name: 'Horizon Homes LLP',
    gstin: '27AAACH7788C1Z3',
    business_address: 'Bandra West, Mumbai',
    rera_agent_number: '',
    pan: 'AAACH7788C',
    bank: {
      account_name: 'Horizon Homes LLP',
      account_number: '778899001122',
      ifsc: 'AXIS0000789',
      bank_name: 'Axis Bank',
    },
    cities: [{ id: 5, name: 'Mumbai', state_code: 'MH', status: 'active', active_leads: 0 }],
    status: 'pending_password_setup',
    twofa_enabled: false,
    total_leads: 0,
    bookings_count: 0,
    commission_total: 0,
    commission_paid: 0,
    payouts_count: 0,
    invite_token: 'demo-partner-setup',
    invite_resends: 0,
    last_login_at: null,
    last_login_ip: null,
    approved_by: 'Super Admin',
    approved_at: '2026-12-19T16:00:00Z',
    created_at: '2026-12-19T16:00:00Z',
    updated_at: '2026-12-19T16:00:00Z',
    deleted_at: null,
    active_sessions: [],
  },
  {
    id: 4,
    partner_code: 'PART0004',
    referral_code: 'OLDPRT04',
    name: 'Old Broker',
    email: 'old@example.com',
    mobile: '9876543204',
    category: 'individual',
    business_name: '',
    gstin: '',
    business_address: '',
    rera_agent_number: '',
    pan: 'AAACZ9999Z',
    bank: {
      account_name: 'Old Broker',
      account_number: '1122334455',
      ifsc: 'HDFC0009999',
      bank_name: 'HDFC Bank',
    },
    cities: [],
    status: 'deleted',
    twofa_enabled: false,
    total_leads: 0,
    bookings_count: 0,
    commission_total: 0,
    commission_paid: 0,
    payouts_count: 0,
    invite_token: 'partner-4-used',
    invite_resends: 0,
    last_login_at: null,
    last_login_ip: null,
    approved_by: 'Super Admin',
    approved_at: '2026-08-01T10:00:00Z',
    created_at: '2026-08-01T10:00:00Z',
    updated_at: '2026-09-01T10:00:00Z',
    deleted_at: '2026-09-01T10:00:00Z',
    active_sessions: [],
  },
];

export const INITIAL_PARTNER_AUDIT_LOGS: PartnerAuditLog[] = [
  {
    id: 'pl-1',
    partner_id: 1,
    action: 'approve',
    summary: 'Partner approved: PART0001 · referral code ROYAL01',
    actor: 'Super Admin',
    timestamp: '2026-10-05T10:00:00Z',
  },
  {
    id: 'pl-2',
    partner_id: 3,
    action: 'create',
    summary: 'Direct created by Super Admin (pending password setup)',
    actor: 'Super Admin',
    timestamp: '2026-12-19T16:00:00Z',
  },
];
