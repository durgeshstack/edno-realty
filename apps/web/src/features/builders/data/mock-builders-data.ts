import type { BuilderAuditLog, BuilderRecord, BuilderType } from '../types';

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export const ACTIVE_CITIES_LIST: Array<{ id: number; name: string; state_code: string }> = [];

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

export const INITIAL_BUILDERS: BuilderRecord[] = [];

export const INITIAL_BUILDER_AUDIT_LOGS: BuilderAuditLog[] = [];
