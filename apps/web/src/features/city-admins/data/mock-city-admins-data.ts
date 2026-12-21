import type {
  CityAdminAuditLog,
  CityAdminCityRef,
  CityAdminRecord,
  PasswordPolicyResult,
} from '../types';

export const AVAILABLE_CITIES_CATALOG: CityAdminCityRef[] = [];

export const INITIAL_CITY_ADMIN_RECORDS: CityAdminRecord[] = [];

export const INITIAL_CITY_ADMIN_AUDIT_LOGS: CityAdminAuditLog[] = [];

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
