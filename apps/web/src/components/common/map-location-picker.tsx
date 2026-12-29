'use client';

import * as React from 'react';
import { Loader2, MapPin, Minus, Plus, Search } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiClient } from '@/lib/api-client';
import {
  GOOGLE_MAPS_DARK_STYLES,
  hasGoogleMapsKey,
  loadGoogleMaps,
  type GoogleMapInstance,
  type GoogleMarkerInstance,
} from '@/lib/google-maps';
import { FIELD_ERROR_CLASS, FIELD_INVALID_BORDER_CLASS } from '@/lib/form-errors';
import { cn } from '@/lib/utils';

export interface MapSuggestion {
  place_id: string;
  description: string;
  main_text: string;
  secondary_text: string;
  latitude: number | null;
  longitude: number | null;
}

export interface MapLocationValue {
  location: string;
  latitude: number;
  longitude: number;
  place_id?: string | null;
}

interface MapLocationPickerProps {
  value: MapLocationValue;
  onChange?: (next: MapLocationValue) => void;
  cityName?: string;
  readOnly?: boolean;
  className?: string;
  locationError?: string | null;
  latitudeError?: string | null;
  longitudeError?: string | null;
}

const CITY_CENTERS: Record<string, { lat: number; lng: number }> = {
  jaipur: { lat: 26.9124, lng: 75.7873 },
  delhi: { lat: 28.6139, lng: 77.209 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  pune: { lat: 18.5204, lng: 73.8567 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  gurgaon: { lat: 28.4595, lng: 77.0266 },
  gurugram: { lat: 28.4595, lng: 77.0266 },
  noida: { lat: 28.5355, lng: 77.391 },
};

function latLngToTilePoint(lat: number, lng: number, zoom: number) {
  const n = 2 ** zoom;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

function tilePointToLatLng(x: number, y: number, zoom: number) {
  const n = 2 ** zoom;
  const lng = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const lat = (latRad * 180) / Math.PI;
  return {
    lat: Math.max(-85, Math.min(85, Number(lat.toFixed(6)))),
    lng: Math.max(-180, Math.min(180, Number(lng.toFixed(6)))),
  };
}

export function getCityDefaultCoordinates(cityName?: string): { lat: number; lng: number } {
  if (!cityName) return { lat: 26.9124, lng: 75.7873 };
  const key = cityName.trim().toLowerCase();
  return CITY_CENTERS[key] ?? { lat: 26.9124, lng: 75.7873 };
}

export function MapLocationPicker({
  value,
  onChange,
  cityName,
  readOnly = false,
  className,
  locationError,
  latitudeError,
  longitudeError,
}: MapLocationPickerProps): React.JSX.Element {
  const [zoom, setZoom] = React.useState(14);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [suggestions, setSuggestions] = React.useState<MapSuggestion[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [reversing, setReversing] = React.useState(false);
  const [showDropdown, setShowDropdown] = React.useState(false);
  const [googleReady, setGoogleReady] = React.useState(false);
  const [googleFailed, setGoogleFailed] = React.useState(false);

  const fallbackContainerRef = React.useRef<HTMLDivElement | null>(null);
  const googleContainerRef = React.useRef<HTMLDivElement | null>(null);
  const googleMapRef = React.useRef<GoogleMapInstance | null>(null);
  const googleMarkerRef = React.useRef<GoogleMarkerInstance | null>(null);
  const searchWrapperRef = React.useRef<HTMLDivElement | null>(null);
  const skipNextSearchRef = React.useRef(false);
  const onChangeRef = React.useRef(onChange);
  const valueRef = React.useRef(value);

  onChangeRef.current = onChange;
  valueRef.current = value;

  const useGoogle = hasGoogleMapsKey() && !googleFailed;

  const reverseFromCoords = React.useCallback(async (lat: number, lng: number) => {
    const roundedLat = Number(lat.toFixed(6));
    const roundedLng = Number(lng.toFixed(6));
    onChangeRef.current?.({ ...valueRef.current, latitude: roundedLat, longitude: roundedLng });

    setReversing(true);
    try {
      const res = await apiClient.get<
        ApiSuccessResponse<{ formatted_address: string; place_id: string | null }>
      >(`/maps/reverse-geocode?lat=${roundedLat}&lng=${roundedLng}`);
      onChangeRef.current?.({
        location: res.data.formatted_address || valueRef.current.location,
        latitude: roundedLat,
        longitude: roundedLng,
        place_id: res.data.place_id ?? valueRef.current.place_id ?? null,
      });
    } catch {
      // Keep coordinates even if reverse-geocode fails
    } finally {
      setReversing(false);
    }
  }, []);

  React.useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  React.useEffect(() => {
    if (readOnly || !cityName) return;
    if (value.latitude === 0 && value.longitude === 0) {
      const center = getCityDefaultCoordinates(cityName);
      onChange?.({
        ...value,
        latitude: center.lat,
        longitude: center.lng,
      });
    }
  }, [cityName, onChange, readOnly, value]);

  // Initialize Google Map
  React.useEffect(() => {
    if (!useGoogle) return;
    let cancelled = false;

    void loadGoogleMaps().then((gmaps) => {
      if (cancelled) return;
      if (!gmaps || !googleContainerRef.current) {
        setGoogleFailed(true);
        return;
      }

      const initialLat = valueRef.current.latitude || getCityDefaultCoordinates(cityName).lat;
      const initialLng = valueRef.current.longitude || getCityDefaultCoordinates(cityName).lng;
      const isDark =
        typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

      const map = new gmaps.Map(googleContainerRef.current, {
        center: { lat: initialLat, lng: initialLng },
        zoom: 15,
        disableDefaultUI: true,
        zoomControl: true,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: false,
        styles: isDark ? GOOGLE_MAPS_DARK_STYLES : undefined,
      });

      const marker = new gmaps.Marker({
        position: { lat: initialLat, lng: initialLng },
        map,
        draggable: !readOnly,
        title: 'Project Location',
      });

      if (!readOnly) {
        map.addListener('click', (e) => {
          const lat = e.latLng?.lat();
          const lng = e.latLng?.lng();
          if (typeof lat !== 'number' || typeof lng !== 'number') return;
          marker.setPosition({ lat, lng });
          map.panTo({ lat, lng });
          void reverseFromCoords(lat, lng);
        });

        marker.addListener('dragend', () => {
          // Retrieve coordinates via map center/marker getPosition if needed
          const m = marker as unknown as { getPosition?: () => { lat: () => number; lng: () => number } };
          const pos = m.getPosition?.();
          if (!pos) return;
          const lat = pos.lat();
          const lng = pos.lng();
          map.panTo({ lat, lng });
          void reverseFromCoords(lat, lng);
        });
      }

      googleMapRef.current = map;
      googleMarkerRef.current = marker;
      setGoogleReady(true);
    });

    return () => {
      cancelled = true;
      googleMarkerRef.current?.setMap(null);
      googleMarkerRef.current = null;
      googleMapRef.current = null;
    };
  }, [cityName, readOnly, reverseFromCoords, useGoogle]);

  // Keep Google Map synced when coordinates change externally (search / manual input)
  React.useEffect(() => {
    if (!googleReady || !googleMapRef.current || !googleMarkerRef.current) return;
    if (!value.latitude && !value.longitude) return;
    const pos = { lat: value.latitude, lng: value.longitude };
    googleMarkerRef.current.setPosition(pos);
    googleMapRef.current.panTo(pos);
  }, [googleReady, value.latitude, value.longitude]);

  React.useEffect(() => {
    if (readOnly) return;
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setShowDropdown(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const params = new URLSearchParams({
          q: cityName && !q.toLowerCase().includes(cityName.toLowerCase()) ? `${q}, ${cityName}` : q,
          lat: String(value.latitude),
          lng: String(value.longitude),
        });
        const res = await apiClient.get<ApiSuccessResponse<{ suggestions: MapSuggestion[] }>>(
          `/maps/autocomplete?${params.toString()}`,
        );
        setSuggestions(res.data.suggestions ?? []);
        setShowDropdown(true);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [cityName, readOnly, searchQuery, value.latitude, value.longitude]);

  const handleFallbackMapClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (readOnly || !fallbackContainerRef.current || !onChange) return;
    const rect = fallbackContainerRef.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);

    const centerTile = latLngToTilePoint(value.latitude, value.longitude, zoom);
    const { lat, lng } = tilePointToLatLng(centerTile.x + dx / 256, centerTile.y + dy / 256, zoom);
    void reverseFromCoords(lat, lng);
  };

  const handleSelectSuggestion = (s: MapSuggestion) => {
    if (!onChange) return;
    skipNextSearchRef.current = true;
    setShowDropdown(false);
    setSearchQuery(s.main_text);

    if (s.latitude !== null && s.longitude !== null) {
      const nextLat = Number(s.latitude.toFixed(6));
      const nextLng = Number(s.longitude.toFixed(6));
      onChange({
        location: s.description,
        latitude: nextLat,
        longitude: nextLng,
        place_id: s.place_id,
      });
      if (googleMapRef.current) {
        googleMapRef.current.setZoom(16);
      }
      return;
    }

    onChange({
      ...value,
      location: s.description,
      place_id: s.place_id,
    });
  };

  const centerTile = latLngToTilePoint(value.latitude, value.longitude, zoom);
  const tileX = Math.floor(centerTile.x);
  const tileY = Math.floor(centerTile.y);
  const fracX = (centerTile.x - tileX) * 256;
  const fracY = (centerTile.y - tileY) * 256;
  const maxTile = 2 ** zoom;

  const tiles: Array<{ key: string; x: number; y: number; offsetX: number; offsetY: number }> = [];
  if (!useGoogle) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = (((tileX + dx) % maxTile) + maxTile) % maxTile;
        const ty = tileY + dy;
        if (ty >= 0 && ty < maxTile) {
          tiles.push({
            key: `${zoom}-${tx}-${ty}`,
            x: tx,
            y: ty,
            offsetX: dx * 256 - fracX,
            offsetY: dy * 256 - fracY,
          });
        }
      }
    }
  }

  return (
    <div className={cn('space-y-3', className)}>
      {!readOnly ? (
        <div ref={searchWrapperRef} className="space-y-1.5">
          <Label htmlFor="map-location-search">Search Location / Landmark</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="map-location-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setShowDropdown(false);
              }}
              placeholder="Search locality, road, or landmark..."
              className="pl-9 pr-8"
            />
            {searching ? (
              <Loader2 className="absolute top-2.5 right-3 h-4 w-4 animate-spin text-muted-foreground" />
            ) : null}
          </div>

          {showDropdown && suggestions.length > 0 ? (
            <div className="max-h-44 w-full overflow-y-auto rounded-md border border-border bg-popover shadow-sm">
              {suggestions.map((s) => (
                <button
                  key={s.place_id}
                  type="button"
                  onClick={() => handleSelectSuggestion(s)}
                  className="flex w-full items-start gap-2 border-b border-border px-3 py-2 text-left text-xs last:border-0 hover:bg-muted/60"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{s.main_text}</p>
                    {s.secondary_text ? (
                      <p className="truncate text-muted-foreground">{s.secondary_text}</p>
                    ) : null}
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="relative overflow-hidden rounded-lg border border-border bg-muted/30">
        {useGoogle ? (
          <div className="relative h-64 w-full bg-slate-900/10">
            <div ref={googleContainerRef} className="h-full w-full" aria-label="Google project location map" />
            {!googleReady ? (
              <div className="absolute inset-0 flex items-center justify-center bg-muted/40 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading Google Maps...
              </div>
            ) : null}
            <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-background/90 px-2 py-1 text-[11px] font-mono text-foreground shadow">
              {reversing
                ? 'Resolving address...'
                : `${value.latitude.toFixed(6)}, ${value.longitude.toFixed(6)}`}
            </div>
            {!readOnly ? (
              <div className="pointer-events-none absolute right-14 bottom-2 rounded bg-background/90 px-2 py-1 text-[11px] text-muted-foreground shadow">
                Click or drag pin to set location
              </div>
            ) : null}
          </div>
        ) : (
          <div
            ref={fallbackContainerRef}
            role={readOnly ? 'img' : 'button'}
            aria-label="Project location map"
            onClick={(e) => void handleFallbackMapClick(e)}
            className={cn(
              'relative h-56 w-full select-none overflow-hidden bg-slate-900/10',
              !readOnly && 'cursor-crosshair',
            )}
          >
            {tiles.map((t) => (
              <img
                key={t.key}
                src={`https://tile.openstreetmap.org/${zoom}/${t.x}/${t.y}.png`}
                alt=""
                draggable={false}
                className="pointer-events-none absolute h-64 w-64 max-w-none"
                style={{
                  left: `calc(50% + ${t.offsetX}px)`,
                  top: `calc(50% + ${t.offsetY}px)`,
                }}
              />
            ))}

            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-full">
              <div className="flex flex-col items-center">
                <MapPin className="h-8 w-8 fill-primary text-primary-foreground drop-shadow-md" />
                <span className="h-1.5 w-1.5 rounded-full bg-black/50" />
              </div>
            </div>

            <div
              className="absolute top-2 right-2 flex flex-col gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="h-7 w-7 shadow"
                onClick={() => setZoom((z) => Math.min(18, z + 1))}
                aria-label="Zoom in"
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="h-7 w-7 shadow"
                onClick={() => setZoom((z) => Math.max(10, z - 1))}
                aria-label="Zoom out"
              >
                <Minus className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-background/90 px-2 py-1 text-[11px] font-mono text-foreground shadow">
              {reversing
                ? 'Resolving address...'
                : `${value.latitude.toFixed(6)}, ${value.longitude.toFixed(6)}`}
            </div>
            {!readOnly ? (
              <div className="pointer-events-none absolute right-2 bottom-2 rounded bg-background/90 px-2 py-1 text-[11px] text-muted-foreground shadow">
                Click map to pin exact location
              </div>
            ) : null}
          </div>
        )}
      </div>

      {!readOnly ? (
        <>
          <div className="space-y-1.5" data-field="location">
            <Label htmlFor="project-location-text">Address / Landmark *</Label>
            <Input
              id="project-location-text"
              value={value.location}
              aria-invalid={Boolean(locationError)}
              onChange={(e) => onChange?.({ ...value, location: e.target.value })}
              placeholder="Ajmer Road, Near Bhankrota, Jaipur"
              className={cn(locationError && FIELD_INVALID_BORDER_CLASS)}
            />
            {locationError ? <p className={FIELD_ERROR_CLASS}>{locationError}</p> : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1" data-field="latitude">
              <Label htmlFor="project-lat">Latitude *</Label>
              <Input
                id="project-lat"
                type="number"
                step="0.000001"
                value={value.latitude}
                aria-invalid={Boolean(latitudeError)}
                onChange={(e) =>
                  onChange?.({ ...value, latitude: Number(e.target.value) || 0 })
                }
                className={cn(latitudeError && FIELD_INVALID_BORDER_CLASS)}
              />
              {latitudeError ? <p className={FIELD_ERROR_CLASS}>{latitudeError}</p> : null}
            </div>
            <div className="space-y-1" data-field="longitude">
              <Label htmlFor="project-lng">Longitude *</Label>
              <Input
                id="project-lng"
                type="number"
                step="0.000001"
                value={value.longitude}
                aria-invalid={Boolean(longitudeError)}
                onChange={(e) =>
                  onChange?.({ ...value, longitude: Number(e.target.value) || 0 })
                }
                className={cn(longitudeError && FIELD_INVALID_BORDER_CLASS)}
              />
              {longitudeError ? <p className={FIELD_ERROR_CLASS}>{longitudeError}</p> : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
