const REF_COOKIE_KEY = 'ref_code';
const REF_STORAGE_KEY = 'edno_ref_code';
const REF_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

/**
 * Captures `?ref=CODE` from the URL into a 30-day cookie with localStorage fallback.
 */
export function captureReferralCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;

  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('ref')?.trim().toUpperCase();
    if (!raw || raw.length > 50 || !/^[A-Z0-9_-]+$/.test(raw)) {
      return null;
    }

    const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${REF_COOKIE_KEY}=${encodeURIComponent(raw)}; Max-Age=${REF_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secureFlag}`;
    window.localStorage?.setItem(REF_STORAGE_KEY, raw);
    return raw;
  } catch {
    return null;
  }
}

/**
 * Reads the stored partner referral code from cookie (or localStorage fallback).
 */
export function getStoredReferralCode(): string | undefined {
  if (typeof window === 'undefined') return undefined;

  try {
    const cookieMatch = document.cookie
      .split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${REF_COOKIE_KEY}=`));
    if (cookieMatch) {
      const value = decodeURIComponent(cookieMatch.slice(REF_COOKIE_KEY.length + 1)).trim();
      if (value) return value.toUpperCase();
    }
  } catch {
    // Fallback below
  }

  try {
    const stored = window.localStorage?.getItem(REF_STORAGE_KEY)?.trim();
    return stored ? stored.toUpperCase() : undefined;
  } catch {
    return undefined;
  }
}
