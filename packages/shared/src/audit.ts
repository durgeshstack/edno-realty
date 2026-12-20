/**
 * Shared Audit Logs Masking, Diff & Role-Scoping Engine (Responsibility #15 — Phase 1)
 */

export type AuditUserType = 'user' | 'builder' | 'partner' | 'customer' | 'system';

export type AuditActionFilter =
  | 'create'
  | 'update'
  | 'delete'
  | 'approve'
  | 'reject'
  | 'confirm'
  | 'cancel'
  | 'status_change'
  | 'verify'
  | 'pay'
  | 'request'
  | 'export'
  | 'kyc_viewed'
  | 'bank_details_viewed'
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'start'
  | 'end'
  | 'crm_verify'
  | 'builder_confirm'
  | 'permission_update';

export const AUDIT_DEFAULT_PAGE_SIZE = 50;
export const AUDIT_MAX_PAGE_SIZE = 100;
export const AUDIT_MAX_EXPORT_ROWS = 100_000;
export const ENTITY_TRAIL_MAX_ENTRIES = 100;

export const AUDIT_ACCOUNTANT_ENTITY_TYPES = [
  'booking',
  'partner_commission',
  'builder_commission',
  'partner_payout',
  'transaction',
  'commission_clawback',
  'quarterly_true_up',
] as const;

const REDACTED_KEYS = new Set([
  'password',
  'password_hash',
  'twofa_secret',
  'token',
  'token_hash',
  'otp',
  'otp_hash',
  'api_key',
  'access_token',
  'refresh_token',
  'secret',
]);

const LAST4_MASK_KEYS = new Set(['bank_account_number', 'aadhaar_number']);

const MIDDLE_MASK_KEYS = new Set(['pan', 'gstin']);

/**
 * Recursively masks sensitive fields before persisting or displaying audit payloads.
 * Leaves `mobile` and `email` unmasked per Responsibility #15 §8.
 */
export function maskSensitiveData(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => maskSensitiveData(item));
  }
  if (typeof value !== 'object') {
    return value;
  }

  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const normalized = key.toLowerCase();
    if (REDACTED_KEYS.has(normalized)) {
      out[key] = '***REDACTED***';
    } else if (LAST4_MASK_KEYS.has(normalized) && typeof raw === 'string') {
      out[key] =
        raw.length <= 4 ? 'X'.repeat(raw.length) : `${'X'.repeat(raw.length - 4)}${raw.slice(-4)}`;
    } else if (MIDDLE_MASK_KEYS.has(normalized) && typeof raw === 'string') {
      if (raw.length <= 4) {
        out[key] = 'X'.repeat(raw.length);
      } else if (raw.length <= 6) {
        out[key] = `${'X'.repeat(raw.length - 2)}${raw.slice(-2)}`;
      } else {
        out[key] = `${raw.slice(0, 3)}${'X'.repeat(raw.length - 6)}${raw.slice(-3)}`;
      }
    } else if (typeof raw === 'object' && raw !== null) {
      out[key] = maskSensitiveData(raw);
    } else {
      out[key] = raw;
    }
  }
  return out;
}

export interface AuditDiffRow {
  field: string;
  old: unknown;
  new: unknown;
}

/**
 * Computes field-by-field differences between two audit snapshots.
 */
export function computeAuditDiff(
  oldValue: Record<string, unknown> | null | undefined,
  newValue: Record<string, unknown> | null | undefined,
): AuditDiffRow[] {
  const prev = oldValue ?? {};
  const next = newValue ?? {};
  const keys = [...new Set([...Object.keys(prev), ...Object.keys(next)])];
  const diffs: AuditDiffRow[] = [];

  for (const field of keys) {
    const o = prev[field] ?? null;
    const n = next[field] ?? null;
    if (JSON.stringify(o) !== JSON.stringify(n)) {
      diffs.push({ field, old: o, new: n });
    }
  }
  return diffs;
}

/**
 * Builds a concise human-readable summary for Entity Trail rows.
 */
export function buildAuditSummary(params: {
  action: string;
  entity_type: string;
  old_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
  impersonator_id?: number | null;
}): string {
  const diffs = computeAuditDiff(params.old_value, params.new_value);
  const impSuffix = params.impersonator_id ? ' (impersonated)' : '';
  if (diffs.length === 1) {
    const d = diffs[0]!;
    return `${d.field}: ${String(d.old ?? 'null')} → ${String(d.new ?? 'null')}${impSuffix}`;
  }
  if (diffs.length > 1) {
    return `${params.action.replace(/_/g, ' ')} (${diffs.length} fields changed)${impSuffix}`;
  }
  return `${params.entity_type.replace(/_/g, ' ')} · ${params.action.replace(/_/g, ' ')}${impSuffix}`;
}

export type AuditReadScope = 'all' | 'city' | 'finance' | 'none';

export function resolveAuditReadScope(user: {
  role: string;
  permissions?: readonly string[];
}): AuditReadScope {
  if (user.role === 'super_admin') return 'all';
  if (user.permissions && !user.permissions.includes('audit.view')) return 'none';
  if (user.role === 'city_admin') return 'city';
  if (user.role === 'accountant') return 'finance';
  if (user.permissions?.includes('audit.view')) return 'all';
  return 'none';
}

export function buildAuditExcelFileName(
  prefix: 'AuditLogs' | 'LoginHistory' | 'ExportHistory',
  isoDate: string,
): string {
  return `${prefix}_${isoDate.slice(0, 10)}.xlsx`;
}
