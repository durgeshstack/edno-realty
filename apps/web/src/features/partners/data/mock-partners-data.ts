import type { PartnerAuditLog, PartnerRecord, PendingPartnerRequest } from '../types';

export const PARTNER_CITIES_CATALOG: Array<{ id: number; name: string; state_code: string }> = [];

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

export const INITIAL_PENDING_PARTNERS: PendingPartnerRequest[] = [];

export const INITIAL_PARTNERS: PartnerRecord[] = [];

export const INITIAL_PARTNER_AUDIT_LOGS: PartnerAuditLog[] = [];
