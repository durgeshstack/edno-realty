'use client';

import * as React from 'react';
import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { fetchLocationAutocomplete, fetchReverseGeocode } from '../api/discovery.api';
import type { CustomerMapSuggestion, DiscoverySearchOrigin } from '../types/discovery.types';

interface LocationSearchInputProps {
  queryValue: string;
  onQueryChange: (value: string) => void;
  origin: DiscoverySearchOrigin | null;
  onOriginSelect: (origin: DiscoverySearchOrigin) => void;
  onOriginClear: () => void;
  selectedCityId?: number | null;
  onGpsError?: (message: string) => void;
  onSubmitSearch?: () => void;
  className?: string;
}

export function LocationSearchInput({
  queryValue,
  onQueryChange,
  origin,
  onOriginSelect,
  onOriginClear,
  selectedCityId,
  onGpsError,
  onSubmitSearch,
  className,
}: LocationSearchInputProps) {
  const [suggestions, setSuggestions] = React.useState<CustomerMapSuggestion[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [locating, setLocating] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [hasSearched, setHasSearched] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const skipNextFetchRef = React.useRef(false);

  React.useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const originLatRef = React.useRef<number | undefined>(origin?.latitude);
  const originLngRef = React.useRef<number | undefined>(origin?.longitude);
  originLatRef.current = origin?.latitude;
  originLngRef.current = origin?.longitude;

  React.useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const q = queryValue.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setHasSearched(false);
      setErrorMessage(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const items = await fetchLocationAutocomplete(q, {
          cityId: selectedCityId ?? undefined,
          lat: originLatRef.current,
          lng: originLngRef.current,
        });
        setSuggestions(items);
        setHasSearched(true);
        setOpen(true);
      } catch (err) {
        setSuggestions([]);
        setHasSearched(true);
        setErrorMessage(
          err instanceof Error && err.message.toLowerCase().includes('too many')
            ? 'Too many requests. Please wait a moment.'
            : 'Location suggestions unavailable right now.',
        );
        setOpen(true);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [queryValue, selectedCityId]);

  const handleSelectSuggestion = async (suggestion: CustomerMapSuggestion) => {
    skipNextFetchRef.current = true;
    setOpen(false);
    setErrorMessage(null);
    onQueryChange(suggestion.main_text || suggestion.display_name);

    if (suggestion.latitude !== null && suggestion.longitude !== null) {
      onOriginSelect({
        display_name: suggestion.display_name,
        latitude: Number(suggestion.latitude.toFixed(6)),
        longitude: Number(suggestion.longitude.toFixed(6)),
        place_id: suggestion.place_id,
      });
      return;
    }

    // Attempt reverse resolution isn't possible without coords; clear previous origin so text search runs
    onOriginClear();
  };

  const handleNearMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const msg = 'Geolocation is not supported by your browser. Search by area instead.';
      setErrorMessage(msg);
      onGpsError?.(msg);
      return;
    }

    setLocating(true);
    setErrorMessage(null);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const accuracyKm =
          typeof position.coords.accuracy === 'number'
            ? Math.round(position.coords.accuracy / 100) / 10
            : null;
        let displayName = `Near ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        let placeId: string | null = null;

        try {
          const resolved = await fetchReverseGeocode(lat, lng);
          if (resolved.display_name) {
            displayName = resolved.display_name;
            placeId = resolved.place_id;
          }
        } catch {
          // Keep coordinate label when reverse geocode fails
        } finally {
          skipNextFetchRef.current = true;
          onQueryChange(displayName);
          onOriginSelect({
            display_name: displayName,
            latitude: lat,
            longitude: lng,
            place_id: placeId,
          });
          if (accuracyKm !== null && accuracyKm > 5) {
            setErrorMessage(
              `Approximate ISP/network location (±${accuracyKm} km). Type your area or adjust the pin on Map view for exact results.`,
            );
          }
          setLocating(false);
          setOpen(false);
        }
      },
      () => {
        const msg = 'Location access denied. Please search by area instead.';
        setErrorMessage(msg);
        onGpsError?.(msg);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  return (
    <div ref={wrapperRef} className={cn('relative w-full', className)}>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            value={queryValue}
            onChange={(e) => {
              onQueryChange(e.target.value);
              if (origin && e.target.value !== origin.display_name) {
                onOriginClear();
              }
            }}
            onFocus={() => {
              if (suggestions.length > 0 || (hasSearched && queryValue.trim().length >= 2)) {
                setOpen(true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setOpen(false);
              } else if (e.key === 'Enter' && onSubmitSearch) {
                e.preventDefault();
                setOpen(false);
                onSubmitSearch();
              }
            }}
            placeholder="Search location, locality, or landmark..."
            aria-label="Location"
            className="h-10 rounded-lg border-border bg-card pl-9 pr-9 text-sm focus-visible:border-gold focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-gold"
          />
          {loading ? (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </span>
          ) : queryValue || origin ? (
            <button
              type="button"
              aria-label="Clear location search"
              onClick={() => {
                skipNextFetchRef.current = true;
                onQueryChange('');
                onOriginClear();
                setSuggestions([]);
                setOpen(false);
                setErrorMessage(null);
              }}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        <Button
          type="button"
          variant={origin ? 'default' : 'outline'}
          size="sm"
          disabled={locating}
          onClick={handleNearMe}
          title="Use my current location"
          className={cn(
            'h-10 shrink-0 rounded-lg px-3 text-xs font-semibold',
            !origin && 'border-border bg-card hover:border-gold',
          )}
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LocateFixed className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">Near Me</span>
        </Button>
      </div>

      {errorMessage && !open ? (
        <p className="mt-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
          {errorMessage}
        </p>
      ) : null}

      {open ? (
        <div
          role="listbox"
          aria-label="Location suggestions"
          className="absolute top-full left-0 z-50 mt-1.5 w-full overflow-hidden rounded-xl border border-border bg-popover shadow-lg"
        >
          {loading ? (
            <div className="space-y-2 p-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-9 animate-pulse rounded-lg bg-muted" />
              ))}
            </div>
          ) : errorMessage ? (
            <div className="px-3.5 py-3 text-xs text-muted-foreground">{errorMessage}</div>
          ) : suggestions.length === 0 ? (
            <div className="px-3.5 py-4 text-center text-xs text-muted-foreground">
              No locations found. Try searching another area or press Search for project names.
            </div>
          ) : (
            <ul className="max-h-64 divide-y divide-border overflow-y-auto">
              {suggestions.map((s) => (
                <li key={s.place_id}>
                  <button
                    type="button"
                    onClick={() => void handleSelectSuggestion(s)}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-accent"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {s.main_text}
                      </p>
                      {s.secondary_text ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {s.secondary_text}
                        </p>
                      ) : null}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}


