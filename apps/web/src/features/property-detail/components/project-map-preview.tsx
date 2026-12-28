'use client';

import * as React from 'react';
import { Check, Copy, ExternalLink, Loader2, MapPin, Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  GOOGLE_MAPS_DARK_STYLES,
  hasGoogleMapsKey,
  loadGoogleMaps,
  type GoogleMapInstance,
  type GoogleMarkerInstance,
} from '@/lib/google-maps';
import type { ProjectMapData } from '../types/property-detail.types';

interface ProjectMapPreviewProps {
  projectName: string;
  location: string | null;
  cityName: string;
  mapData: ProjectMapData | null;
}

function latLngToTilePoint(lat: number, lng: number, zoom: number) {
  const n = 2 ** zoom;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

export function ProjectMapPreview({
  projectName,
  location,
  cityName,
  mapData,
}: ProjectMapPreviewProps) {
  const [zoom, setZoom] = React.useState(mapData?.zoom ?? 15);
  const [copied, setCopied] = React.useState(false);
  const [googleReady, setGoogleReady] = React.useState(false);
  const [googleFailed, setGoogleFailed] = React.useState(false);

  const googleContainerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<GoogleMapInstance | null>(null);
  const markerRef = React.useRef<GoogleMarkerInstance | null>(null);

  const hasCoords =
    typeof mapData?.latitude === 'number' && typeof mapData?.longitude === 'number';
  const lat = hasCoords ? (mapData!.latitude as number) : null;
  const lng = hasCoords ? (mapData!.longitude as number) : null;
  const useGoogle = hasCoords && hasGoogleMapsKey() && !googleFailed;

  React.useEffect(() => {
    if (!useGoogle || lat === null || lng === null) return;
    let cancelled = false;

    void loadGoogleMaps().then((gmaps) => {
      if (cancelled) return;
      if (!gmaps || !googleContainerRef.current) {
        setGoogleFailed(true);
        return;
      }

      const isDark =
        typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

      const map = new gmaps.Map(googleContainerRef.current, {
        center: { lat, lng },
        zoom: mapData?.zoom ?? 15,
        disableDefaultUI: true,
        zoomControl: true,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: true,
        styles: isDark ? GOOGLE_MAPS_DARK_STYLES : undefined,
      });

      const marker = new gmaps.Marker({
        position: { lat, lng },
        map,
        title: projectName,
      });

      mapRef.current = map;
      markerRef.current = marker;
      setGoogleReady(true);
    });

    return () => {
      cancelled = true;
      markerRef.current?.setMap(null);
      markerRef.current = null;
      mapRef.current = null;
    };
  }, [lat, lng, mapData?.zoom, projectName, useGoogle]);

  const tiles = React.useMemo(() => {
    if (useGoogle || lat === null || lng === null) return [];
    const centerTile = latLngToTilePoint(lat, lng, zoom);
    const tileX = Math.floor(centerTile.x);
    const tileY = Math.floor(centerTile.y);
    const fracX = (centerTile.x - tileX) * 256;
    const fracY = (centerTile.y - tileY) * 256;
    const maxTile = 2 ** zoom;

    const list: Array<{ key: string; x: number; y: number; offsetX: number; offsetY: number }> = [];
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const tx = (((tileX + dx) % maxTile) + maxTile) % maxTile;
        const ty = tileY + dy;
        if (ty >= 0 && ty < maxTile) {
          list.push({
            key: `${zoom}-${tx}-${ty}`,
            x: tx,
            y: ty,
            offsetX: dx * 256 - fracX,
            offsetY: dy * 256 - fracY,
          });
        }
      }
    }
    return list;
  }, [lat, lng, useGoogle, zoom]);

  const handleCopyCoords = async () => {
    if (lat === null || lng === null) return;
    try {
      await navigator.clipboard.writeText(`${lat.toFixed(6)}, ${lng.toFixed(6)}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="h-4 w-4 shrink-0 text-gold" />
          <span>{location ? `${location}, ${cityName}` : cityName}</span>
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {lat !== null && lng !== null ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-lg text-xs"
              onClick={() => void handleCopyCoords()}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-verified" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Coordinates Copied' : `${lat.toFixed(4)}, ${lng.toFixed(4)}`}
            </Button>
          ) : null}

          {mapData?.open_in_maps_url ? (
            <Button asChild variant="outline" size="sm" className="h-8 rounded-lg text-xs">
              <a href={mapData.open_in_maps_url} target="_blank" rel="noopener noreferrer">
                Open in Google Maps
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          ) : null}
        </div>
      </div>

      {hasCoords ? (
        useGoogle ? (
          <div className="relative h-80 w-full overflow-hidden rounded-2xl border border-border bg-portal-surface-low">
            <div ref={googleContainerRef} className="h-full w-full" aria-label={`${projectName} map`} />
            {!googleReady ? (
              <div className="absolute inset-0 flex items-center justify-center bg-muted/40 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading Google Maps...
              </div>
            ) : null}
          </div>
        ) : (
          <div className="relative h-72 w-full overflow-hidden rounded-2xl border border-border bg-portal-surface-low">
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

            <div className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-full">
              <div className="flex flex-col items-center">
                <span className="mb-1 whitespace-nowrap rounded-full border border-border bg-card/95 px-2.5 py-0.5 text-[11px] font-bold text-foreground shadow">
                  {projectName}
                </span>
                <MapPin className="h-8 w-8 fill-primary text-primary-foreground drop-shadow-md" />
              </div>
            </div>

            <div className="absolute top-3 right-3 z-20 flex flex-col gap-1">
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="h-8 w-8 bg-card shadow"
                onClick={() => setZoom((z) => Math.min(18, z + 1))}
                aria-label="Zoom in map"
              >
                <Plus className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="h-8 w-8 bg-card shadow"
                onClick={() => setZoom((z) => Math.max(10, z - 1))}
                aria-label="Zoom out map"
              >
                <Minus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )
      ) : (
        <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-portal-surface-low text-center text-sm text-muted-foreground">
          <MapPin className="h-6 w-6 text-gold/70" />
          <p>Exact map pin will be updated shortly.</p>
          {mapData?.open_in_maps_url ? (
            <Button asChild variant="outline" size="sm">
              <a href={mapData.open_in_maps_url} target="_blank" rel="noopener noreferrer">
                Search Area in Maps
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
