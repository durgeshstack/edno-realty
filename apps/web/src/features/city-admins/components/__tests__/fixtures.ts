import type {
  CityAdminAuditLog,
  CityAdminCityRef,
  CityAdminRecord,
  PasswordPolicyResult,
} from '../../types';

export const AVAILABLE_CITIES_CATALOG: CityAdminCityRef[] = [
  { id: 1, name: 'Jaipur', state_code: 'RJ', active_partners: 5, active_builders: 3, active_projects: 12 },
  { id: 2, name: 'Delhi', state_code: 'DL', active_partners: 8, active_builders: 4, active_projects: 15 },
  { id: 3, name: 'Ahmedabad', state_code: 'GJ', active_partners: 6, active_builders: 3, active_projects: 9 },
  { id: 4, name: 'Lucknow', state_code: 'UP', active_partners: 0, active_builders: 0, active_projects: 0 },
  { id: 5, name: 'Indore', state_code: 'MP', active_partners: 0, active_builders: 0, active_projects: 0 },
  { id: 6, name: 'Udaipur', state_code: 'RJ', active_partners: 2, active_builders: 1, active_projects: 3 },
];

export const INITIAL_CITY_ADMIN_RECORDS: CityAdminRecord[] = [
  {
    id: 10,
    employee_code: 'EMP0010',
    first_name: 'Rahul',
    last_name: 'Sharma',
    email: 'rahul@ednorealty.com',
    mobile: '9876543210',
    city: AVAILABLE_CITIES_CATALOG[0] ?? null, // Jaipur (active data)
    status: 'active',
    twofa_enabled: true,
    email_verified_at: '2026-10-02T11:00:00Z',
    last_login_at: '2026-12-20T09:30:00Z',
    last_login_ip: '103.21.44.12',
    created_by: 'Super Admin',
    created_at: '2026-10-01T10:00:00Z',
    updated_at: '2026-12-20T09:30:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-10-01T10:00:00Z',
      expires_at: '2026-10-03T10:00:00Z',
      completed_at: '2026-10-02T11:00:00Z',
      resends: 0,
      invite_token: 'inv-rahul-used',
    },
    active_sessions: [
      {
        id: 'sess-1',
        device: 'Chrome on macOS',
        ip_address: '103.21.44.12',
        last_active_at: '2026-12-20T10:18:00Z',
      },
      {
        id: 'sess-2',
        device: 'Safari on iPhone',
        ip_address: '49.36.112.90',
        last_active_at: '2026-12-20T09:10:00Z',
      },
    ],
  },
  {
    id: 11,
    employee_code: 'EMP0011',
    first_name: 'Priya',
    last_name: 'Singh',
    email: 'priya@ednorealty.com',
    mobile: '9876543211',
    city: AVAILABLE_CITIES_CATALOG[1] ?? null, // Delhi (active data)
    status: 'active',
    twofa_enabled: true,
    email_verified_at: '2026-10-06T12:15:00Z',
    last_login_at: '2026-12-19T14:20:00Z',
    last_login_ip: '117.198.20.4',
    created_by: 'Super Admin',
    created_at: '2026-10-05T11:00:00Z',
    updated_at: '2026-12-19T14:20:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-10-05T11:00:00Z',
      expires_at: '2026-10-07T11:00:00Z',
      completed_at: '2026-10-06T12:15:00Z',
      resends: 0,
      invite_token: 'inv-priya-used',
    },
    active_sessions: [
      {
        id: 'sess-3',
        device: 'Edge on Windows',
        ip_address: '117.198.20.4',
        last_active_at: '2026-12-19T14:20:00Z',
      },
    ],
  },
  {
    id: 12,
    employee_code: 'EMP0012',
    first_name: 'Amit',
    last_name: 'Verma',
    email: 'amit@ednorealty.com',
    mobile: '9876543212',
    city: AVAILABLE_CITIES_CATALOG[2] ?? null, // Ahmedabad (active data)
    status: 'active',
    twofa_enabled: true,
    email_verified_at: '2026-10-13T09:40:00Z',
    last_login_at: '2026-12-18T18:10:00Z',
    last_login_ip: '27.60.15.201',
    created_by: 'Super Admin',
    created_at: '2026-10-12T10:15:00Z',
    updated_at: '2026-12-18T18:10:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-10-12T10:15:00Z',
      expires_at: '2026-10-14T10:15:00Z',
      completed_at: '2026-10-13T09:40:00Z',
      resends: 1,
      invite_token: 'inv-amit-used',
    },
    active_sessions: [],
  },
  {
    id: 13,
    employee_code: 'EMP0013',
    first_name: 'Neha',
    last_name: 'Patel',
    email: 'neha@ednorealty.com',
    mobile: '9876543213',
    city: AVAILABLE_CITIES_CATALOG[3] ?? null, // Lucknow (NO active data → deactivate auto-unassigns)
    status: 'active',
    twofa_enabled: true,
    email_verified_at: '2026-11-05T10:30:00Z',
    last_login_at: '2026-12-17T11:00:00Z',
    last_login_ip: '122.170.5.88',
    created_by: 'Super Admin',
    created_at: '2026-11-04T09:00:00Z',
    updated_at: '2026-12-17T11:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-11-04T09:00:00Z',
      expires_at: '2026-11-06T09:00:00Z',
      completed_at: '2026-11-05T10:30:00Z',
      resends: 0,
      invite_token: 'inv-neha-used',
    },
    active_sessions: [],
  },
  {
    id: 14,
    employee_code: 'EMP0014',
    first_name: 'Anil',
    last_name: 'Joshi',
    email: 'anil@ednorealty.com',
    mobile: '9876543214',
    city: null,
    status: 'pending_setup',
    twofa_enabled: false,
    email_verified_at: null,
    last_login_at: null,
    last_login_ip: null,
    created_by: 'Super Admin',
    created_at: '2026-12-19T15:00:00Z',
    updated_at: '2026-12-19T15:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-12-19T15:00:00Z',
      expires_at: '2026-12-21T15:00:00Z',
      completed_at: null,
      resends: 0,
      invite_token: 'demo-invite-token',
    },
    active_sessions: [],
  },
  {
    id: 15,
    employee_code: 'EMP0015',
    first_name: 'Sneha',
    last_name: 'Mehta',
    email: 'sneha@ednorealty.com',
    mobile: '9876543215',
    city: null,
    status: 'inactive',
    twofa_enabled: true,
    email_verified_at: '2026-09-12T10:00:00Z',
    last_login_at: '2026-11-01T08:00:00Z',
    last_login_ip: '14.142.3.19',
    created_by: 'Super Admin',
    created_at: '2026-09-10T10:00:00Z',
    updated_at: '2026-11-10T10:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-09-10T10:00:00Z',
      expires_at: '2026-09-12T10:00:00Z',
      completed_at: '2026-09-12T10:00:00Z',
      resends: 0,
      invite_token: 'inv-sneha-used',
    },
    active_sessions: [],
  },
  {
    id: 16,
    employee_code: 'EMP0016',
    first_name: 'Kunal',
    last_name: 'Rathore',
    email: 'kunal@ednorealty.com',
    mobile: '9876543216',
    city: null,
    status: 'deleted',
    twofa_enabled: true,
    email_verified_at: '2026-08-05T10:00:00Z',
    last_login_at: '2026-09-28T10:00:00Z',
    last_login_ip: '103.55.10.2',
    created_by: 'Super Admin',
    created_at: '2026-08-01T10:00:00Z',
    updated_at: '2026-10-01T10:00:00Z',
    deleted_at: '2026-10-01T10:00:00Z',
    invite_status: {
      sent_at: '2026-08-01T10:00:00Z',
      expires_at: '2026-08-03T10:00:00Z',
      completed_at: '2026-08-05T10:00:00Z',
      resends: 0,
      invite_token: 'inv-kunal-used',
    },
    active_sessions: [],
  },
];

export const INITIAL_CITY_ADMIN_AUDIT_LOGS: CityAdminAuditLog[] = [
  {
    id: 'ca-log-1',
    user_id: 10,
    action: 'update',
    summary: 'Updated mobile number',
    actor: 'Super Admin',
    timestamp: '2026-12-20T10:00:00Z',
  },
  {
    id: 'ca-log-2',
    user_id: 10,
    action: 'invite_completed',
    summary: 'Completed password + 2FA setup',
    actor: 'Rahul Sharma',
    timestamp: '2026-10-02T11:00:00Z',
  },
  {
    id: 'ca-log-3',
    user_id: 14,
    action: 'invite_sent',
    summary: 'Invite email sent to anil@ednorealty.com (expires in 48h)',
    actor: 'Super Admin',
    timestamp: '2026-12-19T15:00:00Z',
  },
];

export function validatePasswordPolicy(password: string): PasswordPolicyResult {
  const minLength = password.length >= 6;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasUpper = hasLetter;
  const hasLower = hasLetter;
  const hasDigit = /\d/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  return {
    minLength,
    hasUpper,
    hasLower,
    hasDigit,
    hasSpecial,
    valid: minLength && hasLetter && hasDigit && hasSpecial,
  };
}

export function generateMockBackupCodes(): string[] {
  return [
    'EDNO-4821-XKQP',
    'EDNO-9304-MRTV',
    'EDNO-1756-BZLN',
    'EDNO-6419-CWYD',
    'EDNO-2890-GHFS',
    'EDNO-7532-JNPR',
    'EDNO-5048-KLMQ',
    'EDNO-8163-VTWX',
    'EDNO-3927-YZAB',
    'EDNO-6605-DFGH',
  ];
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
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}
