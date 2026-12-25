/**
 * Encodes and decodes numeric entity IDs into URL-safe hex tokens so raw sequential
 * database IDs (e.g. `/roles/1`, `/cities/2`) are never exposed in browser URLs.
 *
 * Layout (8 hex chars = 4 bytes = 32-bit unsigned integer):
 *   - XORs the integer with a fixed 32-bit obfuscation mask
 *   - Rotates bits so sequential IDs (1, 2, 3...) produce visually distinct hex tokens
 *   - Appends a 1-byte checksum (2 hex chars) → 10-character lowercase hex token
 *
 * Note: This is URL obfuscation, NOT cryptographic authorization. Always enforce
 * RBAC and record-level access checks on the backend API.
 */
const OBFUSCATION_MASK = 0x9e3779b1;
const CHECKSUM_SALT = 0x5a;

function computeChecksum(value: number): number {
  return (
    (((value >>> 24) & 0xff) ^
      ((value >>> 16) & 0xff) ^
      ((value >>> 8) & 0xff) ^
      (value & 0xff) ^
      CHECKSUM_SALT) &
    0xff
  );
}

export function encodeRouteId(id: number): string {
  if (!Number.isInteger(id) || id < 0 || id > 0xffffffff) {
    throw new RangeError(`Invalid route ID: ${id}`);
  }
  const masked = (id ^ OBFUSCATION_MASK) >>> 0;
  // Rotate left by 13 bits for better avalanche across sequential IDs
  const rotated = ((masked << 13) | (masked >>> 19)) >>> 0;
  const checksum = computeChecksum(rotated);
  return `${rotated.toString(16).padStart(8, '0')}${checksum.toString(16).padStart(2, '0')}`;
}

export function decodeRouteId(token: string): number | null {
  if (!/^[0-9a-f]{10}$/i.test(token)) {
    return null;
  }
  const normalized = token.toLowerCase();
  const rotated = Number.parseInt(normalized.slice(0, 8), 16) >>> 0;
  const providedChecksum = Number.parseInt(normalized.slice(8, 10), 16) & 0xff;
  if (computeChecksum(rotated) !== providedChecksum) {
    return null;
  }
  // Reverse left rotation (rotate right by 13 bits)
  const masked = ((rotated >>> 13) | (rotated << 19)) >>> 0;
  const id = (masked ^ OBFUSCATION_MASK) >>> 0;
  return id;
}

/**
 * Rewrites raw numeric partner detail links returned by API feeds/notifications
 * (e.g. `/partner/leads/42#top`) into encoded route tokens (`/partner/leads/<hex10>#top`).
 */
export function normalizePartnerLink(link: string | null | undefined): string {
  if (!link) return '/partner/dashboard';
  return link.replace(
    /^(\/partner\/(?:leads|bookings|projects|commissions|payouts)\/)(\d+)(?=$|[/?#])/,
    (_match, prefix: string, rawId: string) => {
      const id = Number.parseInt(rawId, 10);
      return Number.isSafeInteger(id) && id >= 0 ? `${prefix}${encodeRouteId(id)}` : `${prefix}${rawId}`;
    },
  );
}

/**
 * Rewrites raw numeric builder detail links returned by notification APIs
 * (e.g. `/builder/bookings/42`) into encoded route tokens (`/builder/bookings/<hex10>`).
 */
export function normalizeBuilderLink(link: string | null | undefined): string {
  if (!link) return '/builder/dashboard';
  return link.replace(
    /^(\/builder\/(?:bookings|projects|commissions|inventory\/units)\/)(\d+)(?=$|[/?#])/,
    (_match, prefix: string, rawId: string) => {
      const id = Number.parseInt(rawId, 10);
      return Number.isSafeInteger(id) && id >= 0 ? `${prefix}${encodeRouteId(id)}` : `${prefix}${rawId}`;
    },
  );
}
