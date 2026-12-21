import type { ProjectBuilderRef, ProjectCityRef, ProjectRecord, ProjectReviewHistoryEntry } from '../types';

export const PROJECT_CITIES_CATALOG: ProjectCityRef[] = [];

export const PROJECT_BUILDERS_CATALOG: ProjectBuilderRef[] = [];

export const MIN_REASON_LENGTH = 10;
export const MAX_REASON_LENGTH = 1000;

export function validateProjectReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < MIN_REASON_LENGTH) {
    return `Reason must be at least ${MIN_REASON_LENGTH} characters.`;
  }
  if (trimmed.length > MAX_REASON_LENGTH) {
    return `Reason must not exceed ${MAX_REASON_LENGTH} characters.`;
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

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export const INITIAL_PROJECTS: ProjectRecord[] = [];

export const INITIAL_PROJECT_HISTORY: ProjectReviewHistoryEntry[] = [];
