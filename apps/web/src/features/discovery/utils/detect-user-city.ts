import { fetchReverseGeocode } from '../api/discovery.api';
import type { DiscoveryCity } from '../types/discovery.types';

export const SELECTED_CITY_STORAGE_KEY = 'edno_selected_city';

function matchCityByName(cities: DiscoveryCity[], detectedName: string): DiscoveryCity | null {
  const normalized = detectedName.trim().toLowerCase();
  if (!normalized) return null;

  // Exact case-insensitive match first
  const exact = cities.find((c) => c.name.trim().toLowerCase() === normalized);
  if (exact) return exact;

  // Common Indian alias handling (e.g., Bangalore <-> Bengaluru, Gurgaon <-> Gurugram)
  const aliases: Record<string, string[]> = {
    bangalore: ['bengaluru'],
    bengaluru: ['bangalore'],
    gurgaon: ['gurugram'],
    gurugram: ['gurgaon'],
    bombay: ['mumbai'],
    calcutta: ['kolkata'],
    madras: ['chennai'],
  };
  const altNames = aliases[normalized] ?? [];
  if (altNames.length > 0) {
    const aliasMatch = cities.find((c) => altNames.includes(c.name.trim().toLowerCase()));
    if (aliasMatch) return aliasMatch;
  }

  return null;
}

function matchCityInDisplayName(cities: DiscoveryCity[], displayName: string): DiscoveryCity | null {
  if (!displayName) return null;
  const parts = displayName
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const match = matchCityByName(cities, part);
    if (match) return match;
  }
  return null;
}

async function detectViaGrantedGeolocation(cities: DiscoveryCity[]): Promise<DiscoveryCity | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;

  // Only use browser geolocation automatically if permission is already granted
  // so visitors are not interrupted with an unsolicited permission popup on load.
  if (navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      if (status.state !== 'granted') return null;
    } catch {
      return null;
    }
  } else {
    return null;
  }

  return new Promise<DiscoveryCity | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const geo = await fetchReverseGeocode(pos.coords.latitude, pos.coords.longitude);
          resolve(matchCityInDisplayName(cities, geo.display_name));
        } catch {
          resolve(null);
        }
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 5 * 60 * 1000 },
    );
  });
}

async function detectViaIpLookup(cities: DiscoveryCity[]): Promise<DiscoveryCity | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch('https://ipwho.is/', { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { success?: boolean; city?: string };
    if (data.success === false || !data.city) return null;
    return matchCityByName(cities, data.city);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Detects the visitor's city silently (granted geolocation first, IP lookup fallback)
 * and returns the matching active portal city, or null if unmatched/unavailable.
 */
export async function detectActiveUserCity(
  cities: DiscoveryCity[],
): Promise<DiscoveryCity | null> {
  if (cities.length === 0 || typeof window === 'undefined') return null;

  const fromGeo = await detectViaGrantedGeolocation(cities);
  if (fromGeo) return fromGeo;

  return detectViaIpLookup(cities);
}
