import type {
  ExternalUserAuditLog,
  ExternalUserRecord,
  ExternalUserRole,
} from '../../types';

export const INITIAL_EXTERNAL_USERS: ExternalUserRecord[] = [
  {
    id: 20,
    employee_code: 'EMP0020',
    first_name: 'Rajesh',
    last_name: 'Kumar',
    email: 'rajesh@ednorealty.com',
    mobile: '9876543220',
    role: 'accountant',
    status: 'active',
    twofa_enabled: true,
    email_verified_at: '2026-10-10T11:00:00Z',
    last_login_at: '2026-12-20T09:00:00Z',
    last_login_ip: '103.21.44.88',
    created_by: 'Super Admin',
    created_at: '2026-10-09T10:00:00Z',
    updated_at: '2026-12-20T09:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-10-09T10:00:00Z',
      expires_at: '2026-10-11T10:00:00Z',
      completed_at: '2026-10-10T11:00:00Z',
      resends: 0,
      invite_token: 'inv-accountant-20-used',
    },
    active_sessions: [
      {
        id: 'ext-sess-1',
        device: 'Chrome on Windows',
        ip_address: '103.21.44.88',
        last_active_at: '2026-12-20T10:10:00Z',
      },
      {
        id: 'ext-sess-2',
        device: 'Safari on iPad',
        ip_address: '49.36.112.15',
        last_active_at: '2026-12-20T08:45:00Z',
      },
    ],
  },
  {
    id: 21,
    employee_code: 'EMP0021',
    first_name: 'Sunita',
    last_name: 'Sharma',
    email: 'sunita@ednorealty.com',
    mobile: '9876543221',
    role: 'accountant',
    status: 'active',
    twofa_enabled: true,
    email_verified_at: '2026-10-14T10:30:00Z',
    last_login_at: '2026-12-19T16:40:00Z',
    last_login_ip: '117.198.20.99',
    created_by: 'Super Admin',
    created_at: '2026-10-13T09:00:00Z',
    updated_at: '2026-12-19T16:40:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-10-13T09:00:00Z',
      expires_at: '2026-10-15T09:00:00Z',
      completed_at: '2026-10-14T10:30:00Z',
      resends: 0,
      invite_token: 'inv-accountant-21-used',
    },
    active_sessions: [],
  },
  {
    id: 22,
    employee_code: 'EMP0022',
    first_name: 'Vikram',
    last_name: 'Mehta',
    email: 'vikram.acc@ednorealty.com',
    mobile: '9876543222',
    role: 'accountant',
    status: 'pending_setup',
    twofa_enabled: false,
    email_verified_at: null,
    last_login_at: null,
    last_login_ip: null,
    created_by: 'Super Admin',
    created_at: '2026-12-19T12:00:00Z',
    updated_at: '2026-12-19T12:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-12-19T12:00:00Z',
      expires_at: '2026-12-21T12:00:00Z',
      completed_at: null,
      resends: 0,
      invite_token: 'demo-accountant-invite',
    },
    active_sessions: [],
  },
  {
    id: 30,
    employee_code: 'EMP0030',
    first_name: 'Karan',
    last_name: 'Malhotra',
    email: 'karan@ednorealty.com',
    mobile: '9876543230',
    role: 'marketing',
    status: 'active',
    twofa_enabled: false,
    email_verified_at: '2026-11-01T14:00:00Z',
    last_login_at: '2026-12-19T15:00:00Z',
    last_login_ip: '27.60.15.42',
    created_by: 'Super Admin',
    created_at: '2026-10-31T10:00:00Z',
    updated_at: '2026-12-19T15:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-10-31T10:00:00Z',
      expires_at: '2026-11-02T10:00:00Z',
      completed_at: '2026-11-01T14:00:00Z',
      resends: 0,
      invite_token: 'inv-marketing-30-used',
    },
    active_sessions: [
      {
        id: 'ext-sess-3',
        device: 'Chrome on macOS',
        ip_address: '27.60.15.42',
        last_active_at: '2026-12-19T15:00:00Z',
      },
    ],
  },
  {
    id: 31,
    employee_code: 'EMP0031',
    first_name: 'Pooja',
    last_name: 'Nair',
    email: 'pooja.mkt@ednorealty.com',
    mobile: '9876543231',
    role: 'marketing',
    status: 'pending_setup',
    twofa_enabled: false,
    email_verified_at: null,
    last_login_at: null,
    last_login_ip: null,
    created_by: 'Super Admin',
    created_at: '2026-12-20T08:00:00Z',
    updated_at: '2026-12-20T08:00:00Z',
    deleted_at: null,
    invite_status: {
      sent_at: '2026-12-20T08:00:00Z',
      expires_at: '2026-12-22T08:00:00Z',
      completed_at: null,
      resends: 0,
      invite_token: 'demo-marketing-invite',
    },
    active_sessions: [],
  },
  {
    id: 32,
    employee_code: 'EMP0032',
    first_name: 'Ritesh',
    last_name: 'Agarwal',
    email: 'ritesh@ednorealty.com',
    mobile: '9876543232',
    role: 'accountant',
    status: 'deleted',
    twofa_enabled: true,
    email_verified_at: '2026-08-12T10:00:00Z',
    last_login_at: '2026-09-20T10:00:00Z',
    last_login_ip: '103.55.10.22',
    created_by: 'Super Admin',
    created_at: '2026-08-10T10:00:00Z',
    updated_at: '2026-10-02T10:00:00Z',
    deleted_at: '2026-10-02T10:00:00Z',
    invite_status: {
      sent_at: '2026-08-10T10:00:00Z',
      expires_at: '2026-08-12T10:00:00Z',
      completed_at: '2026-08-12T10:00:00Z',
      resends: 0,
      invite_token: 'inv-accountant-32-used',
    },
    active_sessions: [],
  },
];

export const INITIAL_EXTERNAL_AUDIT_LOGS: ExternalUserAuditLog[] = [
  {
    id: 'ext-log-1',
    user_id: 20,
    action: 'invite_completed',
    summary: 'Completed password + mandatory 2FA setup',
    actor: 'Rajesh Kumar',
    timestamp: '2026-10-10T11:00:00Z',
  },
  {
    id: 'ext-log-2',
    user_id: 22,
    action: 'invite_sent',
    summary: 'Invite sent to vikram.acc@ednorealty.com (2FA mandatory)',
    actor: 'Super Admin',
    timestamp: '2026-12-19T12:00:00Z',
  },
  {
    id: 'ext-log-3',
    user_id: 31,
    action: 'invite_sent',
    summary: 'Invite sent to pooja.mkt@ednorealty.com (2FA optional)',
    actor: 'Super Admin',
    timestamp: '2026-12-20T08:00:00Z',
  },
];

export function formatRoleLabel(role: ExternalUserRole): string {
  return role === 'accountant' ? 'Accountant' : 'Marketing';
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
