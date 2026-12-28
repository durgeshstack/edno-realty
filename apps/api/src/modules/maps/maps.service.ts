import { env } from '../../config/env.js';

export interface MapSuggestion {
  place_id: string;
  description: string;
  main_text: string;
  secondary_text: string;
  latitude: number | null;
  longitude: number | null;
}

export interface ReverseGeocodeResult {
  formatted_address: string;
  place_id: string | null;
  latitude: number;
  longitude: number;
}

let cachedOAuthToken: { token: string; expiresAtMs: number } | null = null;

async function getOlaAuthHeadersOrKey(): Promise<{
  headers: Record<string, string>;
  apiKeyQuery: string;
}> {
  if (env.OLA_MAP_API_KEY) {
    return { headers: {}, apiKeyQuery: `api_key=${encodeURIComponent(env.OLA_MAP_API_KEY)}` };
  }

  if (env.OLA_MAP_CLIENT_ID && env.OLA_MAP_CLIENT_SECRET) {
    if (cachedOAuthToken && Date.now() < cachedOAuthToken.expiresAtMs - 30_000) {
      return {
        headers: { Authorization: `Bearer ${cachedOAuthToken.token}` },
        apiKeyQuery: '',
      };
    }

    const body = new URLSearchParams({
      grant_type: 'client_credentials',
      scope: 'openid',
      client_id: env.OLA_MAP_CLIENT_ID,
      client_secret: env.OLA_MAP_CLIENT_SECRET,
    });

    const tokenRes = await fetch(
      'https://account.olamaps.io/realms/olamaps/protocol/openid-connect/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(5000),
      },
    );

    if (tokenRes.ok) {
      const json = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
      if (json.access_token) {
        cachedOAuthToken = {
          token: json.access_token,
          expiresAtMs: Date.now() + (json.expires_in ?? 300) * 1000,
        };
        return {
          headers: { Authorization: `Bearer ${json.access_token}` },
          apiKeyQuery: '',
        };
      }
    }
  }

  if (env.OLA_MAP_CLIENT_SECRET) {
    return {
      headers: {},
      apiKeyQuery: `api_key=${encodeURIComponent(env.OLA_MAP_CLIENT_SECRET)}`,
    };
  }

  return { headers: {}, apiKeyQuery: '' };
}

async function resolveGooglePlaceLatLng(
  placeId: string,
): Promise<{ lat: number; lng: number } | null> {
  if (!env.GOOGLE_MAPS_API_KEY || !placeId) return null;
  try {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
      {
        headers: {
          'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
          'X-Goog-FieldMask': 'location',
        },
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      location?: { latitude?: number; longitude?: number };
    };
    if (
      typeof data.location?.latitude === 'number' &&
      typeof data.location?.longitude === 'number'
    ) {
      return { lat: data.location.latitude, lng: data.location.longitude };
    }
  } catch {
    return null;
  }
  return null;
}

export async function autocompletePlaces(
  query: string,
  lat?: number,
  lng?: number,
): Promise<MapSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  // 1. Try Google Places API (New) if configured
  if (env.GOOGLE_MAPS_API_KEY) {
    try {
      const body: Record<string, unknown> = { input: q };
      if (lat !== undefined && lng !== undefined) {
        body.locationBias = {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 50000,
          },
        };
      }
      const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          suggestions?: Array<{
            placePrediction?: {
              placeId?: string;
              text?: { text?: string };
              structuredFormat?: {
                mainText?: { text?: string };
                secondaryText?: { text?: string };
              };
            };
          }>;
        };
        const predictions = (data.suggestions ?? [])
          .map((s) => s.placePrediction)
          .filter((p): p is NonNullable<typeof p> => Boolean(p?.placeId))
          .slice(0, 6);

        if (predictions.length > 0) {
          const resolved = await Promise.all(
            predictions.map(async (p) => {
              const coords = await resolveGooglePlaceLatLng(p.placeId!);
              const full = p.text?.text ?? q;
              return {
                place_id: p.placeId!,
                description: full,
                main_text: p.structuredFormat?.mainText?.text ?? full,
                secondary_text: p.structuredFormat?.secondaryText?.text ?? '',
                latitude: coords ? coords.lat : null,
                longitude: coords ? coords.lng : null,
              };
            }),
          );
          return resolved;
        }
      }
    } catch {
      // Fallback to Ola Maps / Nominatim below
    }
  }

  // 2. Try Ola Maps Autocomplete if configured
  if (env.OLA_MAP_API_KEY || env.OLA_MAP_CLIENT_SECRET) {
    try {
      const { headers, apiKeyQuery } = await getOlaAuthHeadersOrKey();
      const params = new URLSearchParams({ input: q });
      if (lat !== undefined && lng !== undefined) {
        params.set('location', `${lat},${lng}`);
      }
      const url = `https://api.olamaps.io/places/v1/autocomplete?${params.toString()}${apiKeyQuery ? `&${apiKeyQuery}` : ''}`;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const data = (await res.json()) as {
          predictions?: Array<{
            place_id?: string;
            description?: string;
            structured_formatting?: { main_text?: string; secondary_text?: string };
            geometry?: { location?: { lat?: number; lng?: number } };
          }>;
        };
        if (Array.isArray(data.predictions) && data.predictions.length > 0) {
          return data.predictions.slice(0, 6).map((p, idx) => ({
            place_id: p.place_id ?? `ola:${idx}`,
            description: p.description ?? q,
            main_text: p.structured_formatting?.main_text ?? p.description ?? q,
            secondary_text: p.structured_formatting?.secondary_text ?? '',
            latitude: typeof p.geometry?.location?.lat === 'number' ? p.geometry.location.lat : null,
            longitude: typeof p.geometry?.location?.lng === 'number' ? p.geometry.location.lng : null,
          }));
        }
      }
    } catch {
      // Fallback to Nominatim below
    }
  }

  // 2. Graceful fallback via OpenStreetMap Nominatim
  try {
    const params = new URLSearchParams({
      format: 'jsonv2',
      q,
      limit: '6',
      addressdetails: '1',
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: { 'User-Agent': 'EdnoRealtyPortal/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const items = (await res.json()) as Array<{
        place_id?: number | string;
        display_name?: string;
        name?: string;
        lat?: string;
        lon?: string;
      }>;
      return items.map((item) => {
        const full = item.display_name ?? q;
        const parts = full.split(',').map((s) => s.trim());
        return {
          place_id: item.place_id ? `osm:${item.place_id}` : `osm:${full.slice(0, 24)}`,
          description: full,
          main_text: item.name || parts[0] || full,
          secondary_text: parts.slice(1, 4).join(', '),
          latitude: item.lat ? Number(item.lat) : null,
          longitude: item.lon ? Number(item.lon) : null,
        };
      });
    }
  } catch {
    // Ignore network failures in offline environments
  }

  return [];
}

export async function reverseGeocode(lat: number, lng: number): Promise<ReverseGeocodeResult> {
  // 1. Try Google Geocoding API if configured
  if (env.GOOGLE_MAPS_API_KEY) {
    try {
      const params = new URLSearchParams({
        latlng: `${lat},${lng}`,
        key: env.GOOGLE_MAPS_API_KEY,
      });
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`,
        { signal: AbortSignal.timeout(8000) },
      );
      if (res.ok) {
        const data = (await res.json()) as {
          status?: string;
          results?: Array<{ formatted_address?: string; place_id?: string }>;
        };
        const first = data.results?.[0];
        if (data.status === 'OK' && first?.formatted_address) {
          return {
            formatted_address: first.formatted_address,
            place_id: first.place_id ?? null,
            latitude: lat,
            longitude: lng,
          };
        }
      }
    } catch {
      // Fallback to Ola Maps / Nominatim below
    }
  }

  // 2. Try Ola Maps Reverse Geocode if configured
  if (env.OLA_MAP_API_KEY || env.OLA_MAP_CLIENT_SECRET) {
    try {
      const { headers, apiKeyQuery } = await getOlaAuthHeadersOrKey();
      const params = new URLSearchParams({ latlng: `${lat},${lng}` });
      const url = `https://api.olamaps.io/places/v1/reverse-geocode?${params.toString()}${apiKeyQuery ? `&${apiKeyQuery}` : ''}`;
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ formatted_address?: string; place_id?: string }>;
        };
        const first = data.results?.[0];
        if (first?.formatted_address) {
          return {
            formatted_address: first.formatted_address,
            place_id: first.place_id ?? null,
            latitude: lat,
            longitude: lng,
          };
        }
      }
    } catch {
      // Fallback to Nominatim below
    }
  }

  // 2. Graceful fallback via OpenStreetMap Nominatim
  try {
    const params = new URLSearchParams({
      format: 'jsonv2',
      lat: String(lat),
      lon: String(lng),
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
      headers: { 'User-Agent': 'EdnoRealtyPortal/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const data = (await res.json()) as { display_name?: string; place_id?: number | string };
      if (data.display_name) {
        return {
          formatted_address: data.display_name,
          place_id: data.place_id ? `osm:${data.place_id}` : null,
          latitude: lat,
          longitude: lng,
        };
      }
    }
  } catch {
    // Fallback to coordinate label
  }

  return {
    formatted_address: `Pinned Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
    place_id: null,
    latitude: lat,
    longitude: lng,
  };
}
