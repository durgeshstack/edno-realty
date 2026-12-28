'use client';

import * as React from 'react';
import { Building2, Loader2, LocateFixed, MapPin, Minus, Navigation, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { resolveMediaUrl } from '@/lib/api-client';
import {
  GOOGLE_MAPS_DARK_STYLES,
  hasGoogleMapsKey,
  loadGoogleMaps,
  type GoogleCircleInstance,
  type GoogleMapInstance,
  type GoogleMarkerInstance,
  type GoogleMapsNamespace,
} from '@/lib/google-maps';
import { cn } from '@/lib/utils';
import { fetchReverseGeocode } from '../api/discovery.api';
import type {
  DiscoveryProjectCardItem,
  DiscoveryRadiusKm,
  DiscoverySearchOrigin,
} from '../types/discovery.types';
import { formatCompactInr, formatPriceRangeInr } from '../utils/format';

interface DiscoveryMapViewProps {
  projects: DiscoveryProjectCardItem[];
  origin: DiscoverySearchOrigin | null;
  radiusKm: DiscoveryRadiusKm | null;
  onOriginChange: (origin: DiscoverySearchOrigin) => void;
  onViewDetails: (projectId: number) => void;
  highlightedId: number | null;
  onHighlight: (projectId: number | null) => void;
}

const DEFAULT_INDIA_CENTER = { lat: 26.9124, lng: 75.7873 };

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

function metersPerPixel(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

interface MarkerCluster {
  key: string;
  lat: number;
  lng: number;
  pixelX: number;
  pixelY: number;
  items: DiscoveryProjectCardItem[];
}

export function DiscoveryMapView({
  projects,
  origin,
  radiusKm,
  onOriginChange,
  onViewDetails,
  highlightedId,
  onHighlight,
}: DiscoveryMapViewProps) {
  const geoProjects = React.useMemo(
    () =>
      projects.filter(
        (p): p is DiscoveryProjectCardItem & { latitude: number; longitude: number } =>
          typeof p.latitude === 'number' && typeof p.longitude === 'number',
      ),
    [projects],
  );

  const initialCenter = React.useMemo(() => {
    if (origin) return { lat: origin.latitude, lng: origin.longitude };
    if (geoProjects.length > 0) {
      const avgLat = geoProjects.reduce((s, p) => s + p.latitude, 0) / geoProjects.length;
      const avgLng = geoProjects.reduce((s, p) => s + p.longitude, 0) / geoProjects.length;
      return { lat: avgLat, lng: avgLng };
    }
    return DEFAULT_INDIA_CENTER;
  }, [geoProjects, origin]);

  const [center, setCenter] = React.useState(initialCenter);
  const [zoom, setZoom] = React.useState(origin ? 12 : geoProjects.length > 1 ? 11 : 12);
  const [selectedProjectId, setSelectedProjectId] = React.useState<number | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [containerSize, setContainerSize] = React.useState({ width: 720, height: 520 });
  const [googleReady, setGoogleReady] = React.useState(false);
  const [googleFailed, setGoogleFailed] = React.useState(false);

  const mapRef = React.useRef<HTMLDivElement | null>(null);
  const googleContainerRef = React.useRef<HTMLDivElement | null>(null);
  const gmapsNsRef = React.useRef<GoogleMapsNamespace | null>(null);
  const googleMapRef = React.useRef<GoogleMapInstance | null>(null);
  const projectMarkersRef = React.useRef<Map<number, GoogleMarkerInstance>>(new Map());
  const originMarkerRef = React.useRef<GoogleMarkerInstance | null>(null);
  const radiusCircleRef = React.useRef<GoogleCircleInstance | null>(null);
  const dragOriginRef = React.useRef<{ x: number; y: number; startTileX: number; startTileY: number } | null>(null);
  const movedDuringDragRef = React.useRef(false);

  const useGoogle = hasGoogleMapsKey() && !googleFailed;

  const originLat = origin?.latitude;
  const originLng = origin?.longitude;

  const handleSetOriginFromCoords = React.useCallback(
    async (lat: number, lng: number) => {
      let displayName = `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
      let placeId: string | null = null;
      try {
        const resolved = await fetchReverseGeocode(lat, lng);
        if (resolved.display_name) {
          displayName = resolved.display_name;
          placeId = resolved.place_id;
        }
      } catch {
        // Keep coordinate label
      }
      onOriginChange({
        display_name: displayName,
        latitude: lat,
        longitude: lng,
        place_id: placeId,
      });
    },
    [onOriginChange],
  );

  const setOriginRef = React.useRef(handleSetOriginFromCoords);
  setOriginRef.current = handleSetOriginFromCoords;

  const onHighlightRef = React.useRef(onHighlight);
  onHighlightRef.current = onHighlight;

  React.useEffect(() => {
    if (typeof originLat === 'number' && typeof originLng === 'number') {
      setCenter({ lat: originLat, lng: originLng });
      googleMapRef.current?.panTo({ lat: originLat, lng: originLng });
    }
  }, [originLat, originLng]);

  React.useEffect(() => {
    const el = mapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setContainerSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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

      const isDark =
        typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

      const map = new gmaps.Map(googleContainerRef.current, {
        center: initialCenter,
        zoom,
        disableDefaultUI: true,
        zoomControl: false,
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: false,
        styles: isDark ? GOOGLE_MAPS_DARK_STYLES : undefined,
      });

      map.addListener('click', (e) => {
        const lat = e.latLng?.lat();
        const lng = e.latLng?.lng();
        if (typeof lat !== 'number' || typeof lng !== 'number') return;
        void setOriginRef.current(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      });

      gmapsNsRef.current = gmaps;
      googleMapRef.current = map;
      setGoogleReady(true);
    });

    const markersMap = projectMarkersRef.current;
    return () => {
      cancelled = true;
      for (const m of markersMap.values()) m.setMap(null);
      markersMap.clear();
      originMarkerRef.current?.setMap(null);
      originMarkerRef.current = null;
      radiusCircleRef.current?.setMap(null);
      radiusCircleRef.current = null;
      googleMapRef.current = null;
      gmapsNsRef.current = null;
    };
  }, [useGoogle]);

  // Sync Google Map project markers
  React.useEffect(() => {
    const gmaps = gmapsNsRef.current;
    const map = googleMapRef.current;
    if (!googleReady || !gmaps || !map) return;

    const existing = projectMarkersRef.current;
    const activeIds = new Set(geoProjects.map((p) => p.id));

    for (const [id, marker] of existing.entries()) {
      if (!activeIds.has(id)) {
        marker.setMap(null);
        existing.delete(id);
      }
    }

    for (const p of geoProjects) {
      const isActive = highlightedId === p.id || selectedProjectId === p.id;
      const pinLabel = p.price_range.min ? formatCompactInr(p.price_range.min) : p.name.slice(0, 10);

      let marker = existing.get(p.id);
      if (!marker) {
        marker = new gmaps.Marker({
          position: { lat: p.latitude, lng: p.longitude },
          map,
          title: p.name,
          label: {
            text: pinLabel,
            color: isActive ? '#111827' : '#ffffff',
            fontSize: '11px',
            fontWeight: '700',
          },
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            scale: 18,
            fillColor: isActive ? '#d4a64a' : '#1e293b',
            fillOpacity: 0.96,
            strokeColor: isActive ? '#ffffff' : '#d4a64a',
            strokeWeight: isActive ? 2.5 : 1.5,
          },
        });
        marker.addListener('click', () => {
          setSelectedProjectId(p.id);
          onHighlightRef.current(p.id);
        });
        marker.addListener('mouseover', () => onHighlightRef.current(p.id));
        marker.addListener('mouseout', () => onHighlightRef.current(null));
        existing.set(p.id, marker);
      } else {
        marker.setPosition({ lat: p.latitude, lng: p.longitude });
        marker.setZIndex(isActive ? 999 : 10);
        marker.setLabel({
          text: pinLabel,
          color: isActive ? '#111827' : '#ffffff',
          fontSize: '11px',
          fontWeight: '700',
        });
        marker.setIcon({
          path: gmaps.SymbolPath.CIRCLE,
          scale: isActive ? 21 : 18,
          fillColor: isActive ? '#d4a64a' : '#1e293b',
          fillOpacity: 0.96,
          strokeColor: isActive ? '#ffffff' : '#d4a64a',
          strokeWeight: isActive ? 2.5 : 1.5,
        });
      }
    }
  }, [geoProjects, googleReady, highlightedId, selectedProjectId]);

  // Sync Google Map origin marker & radius circle
  React.useEffect(() => {
    const gmaps = gmapsNsRef.current;
    const map = googleMapRef.current;
    if (!googleReady || !gmaps || !map) return;

    if (origin) {
      if (!originMarkerRef.current) {
        originMarkerRef.current = new gmaps.Marker({
          position: { lat: origin.latitude, lng: origin.longitude },
          map,
          title: 'Search Origin',
          zIndex: 1000,
        });
      } else {
        originMarkerRef.current.setPosition({ lat: origin.latitude, lng: origin.longitude });
        originMarkerRef.current.setMap(map);
      }

      if (radiusKm) {
        if (!radiusCircleRef.current) {
          radiusCircleRef.current = new gmaps.Circle({
            map,
            center: { lat: origin.latitude, lng: origin.longitude },
            radius: radiusKm * 1000,
            fillColor: '#d4a64a',
            fillOpacity: 0.14,
            strokeColor: '#d4a64a',
            strokeOpacity: 0.85,
            strokeWeight: 2,
            clickable: false,
          });
        } else {
          radiusCircleRef.current.setCenter({ lat: origin.latitude, lng: origin.longitude });
          radiusCircleRef.current.setRadius(radiusKm * 1000);
          radiusCircleRef.current.setMap(map);
        }
      } else {
        radiusCircleRef.current?.setMap(null);
      }
    } else {
      originMarkerRef.current?.setMap(null);
      radiusCircleRef.current?.setMap(null);
    }
  }, [googleReady, origin, radiusKm]);

  const centerTile = latLngToTilePoint(center.lat, center.lng, zoom);
  const tileX = Math.floor(centerTile.x);
  const tileY = Math.floor(centerTile.y);
  const fracX = (centerTile.x - tileX) * 256;
  const fracY = (centerTile.y - tileY) * 256;
  const maxTile = 2 ** zoom;

  const tiles: Array<{ key: string; x: number; y: number; offsetX: number; offsetY: number }> = [];
  if (!useGoogle) {
    const tilesXRange = Math.ceil(containerSize.width / 512) + 1;
    const tilesYRange = Math.ceil(containerSize.height / 512) + 1;
    for (let dx = -tilesXRange; dx <= tilesXRange; dx++) {
      for (let dy = -tilesYRange; dy <= tilesYRange; dy++) {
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

  const projectToOffset = React.useCallback(
    (lat: number, lng: number) => {
      const pt = latLngToTilePoint(lat, lng, zoom);
      return {
        x: (pt.x - centerTile.x) * 256,
        y: (pt.y - centerTile.y) * 256,
      };
    },
    [centerTile.x, centerTile.y, zoom],
  );

  const clusters = React.useMemo<MarkerCluster[]>(() => {
    if (useGoogle) return [];
    const thresholdPx = zoom <= 10 ? 64 : zoom <= 12 ? 42 : 24;
    const out: MarkerCluster[] = [];

    for (const p of geoProjects) {
      const pos = projectToOffset(p.latitude, p.longitude);
      if (
        Math.abs(pos.x) > containerSize.width / 2 + 80 ||
        Math.abs(pos.y) > containerSize.height / 2 + 80
      ) {
        continue;
      }

      const existing = out.find(
        (c) => Math.hypot(c.pixelX - pos.x, c.pixelY - pos.y) < thresholdPx,
      );
      if (existing) {
        existing.items.push(p);
        const count = existing.items.length;
        existing.pixelX = (existing.pixelX * (count - 1) + pos.x) / count;
        existing.pixelY = (existing.pixelY * (count - 1) + pos.y) / count;
        existing.lat = (existing.lat * (count - 1) + p.latitude) / count;
        existing.lng = (existing.lng * (count - 1) + p.longitude) / count;
      } else {
        out.push({
          key: `cluster-${p.id}`,
          lat: p.latitude,
          lng: p.longitude,
          pixelX: pos.x,
          pixelY: pos.y,
          items: [p],
        });
      }
    }
    return out;
  }, [containerSize.height, containerSize.width, geoProjects, projectToOffset, useGoogle, zoom]);

  const originOffset = !useGoogle && origin ? projectToOffset(origin.latitude, origin.longitude) : null;
  const radiusPixelDiameter =
    !useGoogle && origin && radiusKm
      ? Math.max(24, (radiusKm * 1000 * 2) / metersPerPixel(origin.latitude, zoom))
      : null;

  const selectedProject =
    selectedProjectId !== null
      ? projects.find((p) => p.id === selectedProjectId) ?? null
      : null;

  const handleZoomChange = (delta: number) => {
    setZoom((z) => {
      const next = Math.max(5, Math.min(18, z + delta));
      googleMapRef.current?.setZoom(next);
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    movedDuringDragRef.current = false;
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      startTileX: centerTile.x,
      startTileY: centerTile.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      movedDuringDragRef.current = true;
    }
    const next = tilePointToLatLng(
      dragOriginRef.current.startTileX - dx / 256,
      dragOriginRef.current.startTileY - dy / 256,
      zoom,
    );
    setCenter(next);
  };

  const handlePointerUp = () => {
    dragOriginRef.current = null;
  };

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (movedDuringDragRef.current) {
      movedDuringDragRef.current = false;
      return;
    }
    if ((e.target as HTMLElement).closest('button')) return;
    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const { lat, lng } = tilePointToLatLng(centerTile.x + dx / 256, centerTile.y + dy / 256, zoom);
    void handleSetOriginFromCoords(lat, lng);
  };

  const handleCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCenter({ lat, lng });
        setZoom(13);
        googleMapRef.current?.panTo({ lat, lng });
        googleMapRef.current?.setZoom(13);
        await handleSetOriginFromCoords(lat, lng);
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  return (
    <div className="grid grid-cols-1 gap-4 overflow-hidden rounded-2xl border border-border bg-card shadow-card lg:grid-cols-[1.55fr_1fr]">
      {/* Map Panel */}
      <div className="relative h-[440px] overflow-hidden bg-portal-surface-low lg:h-[600px]">
        {useGoogle ? (
          <div className="relative h-full w-full">
            <div
              ref={googleContainerRef}
              className="h-full w-full"
              role="region"
              aria-label="Interactive Google project map"
            />
            {!googleReady ? (
              <div className="absolute inset-0 flex items-center justify-center bg-muted/40 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading Google Maps...
              </div>
            ) : null}
          </div>
        ) : (
          <div
            ref={mapRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onClick={handleMapClick}
            className="relative h-full w-full cursor-grab select-none overflow-hidden active:cursor-grabbing"
            role="region"
            aria-label="Interactive project map"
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

            {originOffset && radiusPixelDiameter ? (
              <div
                className="pointer-events-none absolute rounded-full border-2 border-gold bg-gold/15 transition-all"
                style={{
                  width: radiusPixelDiameter,
                  height: radiusPixelDiameter,
                  left: `calc(50% + ${originOffset.x}px)`,
                  top: `calc(50% + ${originOffset.y}px)`,
                  transform: 'translate(-50%, -50%)',
                }}
              />
            ) : null}

            {originOffset ? (
              <div
                className="pointer-events-none absolute z-20"
                style={{
                  left: `calc(50% + ${originOffset.x}px)`,
                  top: `calc(50% + ${originOffset.y}px)`,
                  transform: 'translate(-50%, -100%)',
                }}
              >
                <div className="flex flex-col items-center">
                  <span className="mb-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground shadow">
                    Origin
                  </span>
                  <MapPin className="h-7 w-7 fill-gold text-primary drop-shadow-md" />
                </div>
              </div>
            ) : null}

            {clusters.map((cluster) => {
              if (cluster.items.length > 1) {
                return (
                  <button
                    key={cluster.key}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCenter({ lat: cluster.lat, lng: cluster.lng });
                      setZoom((z) => Math.min(17, z + 2));
                    }}
                    style={{
                      left: `calc(50% + ${cluster.pixelX}px)`,
                      top: `calc(50% + ${cluster.pixelY}px)`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className="absolute z-20 flex h-10 min-w-10 items-center justify-center rounded-full border-2 border-card bg-primary px-2 text-xs font-bold tabular-nums text-primary-foreground shadow-lg transition-transform hover:scale-110"
                    title={`${cluster.items.length} projects — click to zoom in`}
                  >
                    {cluster.items.length}
                  </button>
                );
              }

              const p = cluster.items[0]!;
              const isActive = highlightedId === p.id || selectedProjectId === p.id;
              const pinPrice = p.price_range.min
                ? formatCompactInr(p.price_range.min)
                : p.name.slice(0, 12);

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedProjectId(p.id);
                    onHighlight(p.id);
                  }}
                  onMouseEnter={() => onHighlight(p.id)}
                  onMouseLeave={() => onHighlight(null)}
                  style={{
                    left: `calc(50% + ${cluster.pixelX}px)`,
                    top: `calc(50% + ${cluster.pixelY}px)`,
                    transform: 'translate(-50%, -100%)',
                  }}
                  className={cn(
                    'absolute z-20 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold tabular-nums shadow-md transition-all',
                    isActive
                      ? 'z-30 scale-110 border-gold bg-gold text-primary'
                      : 'border-border bg-card text-foreground hover:border-gold hover:bg-primary hover:text-primary-foreground',
                  )}
                >
                  {pinPrice}
                </button>
              );
            })}
          </div>
        )}

        {/* Map Controls */}
        <div className="absolute top-3 right-3 z-30 flex flex-col gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="h-8 w-8 bg-card shadow"
            onClick={() => handleZoomChange(1)}
            aria-label="Zoom in"
          >
            <Plus className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="h-8 w-8 bg-card shadow"
            onClick={() => handleZoomChange(-1)}
            aria-label="Zoom out"
          >
            <Minus className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            disabled={locating}
            className="h-8 w-8 bg-card shadow"
            onClick={handleCurrentLocation}
            aria-label="Use current location"
            title="Center on current location"
          >
            <LocateFixed className="h-4 w-4" />
          </Button>
        </div>

        {/* Hint pill */}
        <div className="pointer-events-none absolute top-3 left-3 z-30 rounded-full border border-border bg-card/95 px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-sm backdrop-blur-sm">
          Click map to move search pin{radiusKm ? ` • ${radiusKm} km radius` : ''}
        </div>

        {/* Selected Pin Popup */}
        {selectedProject ? (
          <div className="absolute right-3 bottom-3 left-3 z-30 mx-auto max-w-sm rounded-xl border border-border bg-card p-3 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-portal-surface-low">
                {selectedProject.cover_image_url ? (
                  <img
                    src={resolveMediaUrl(selectedProject.cover_image_url)}
                    alt={selectedProject.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                    <Building2 className="h-6 w-6" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate text-sm font-bold text-foreground">
                    {selectedProject.name}
                  </p>
                  <button
                    type="button"
                    aria-label="Close popup"
                    onClick={() => setSelectedProjectId(null)}
                    className="rounded p-0.5 text-muted-foreground hover:bg-muted"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {selectedProject.location ?? selectedProject.city.name}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold tabular-nums text-foreground">
                    {formatPriceRangeInr(
                      selectedProject.price_range.min,
                      selectedProject.price_range.max,
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => onViewDetails(selectedProject.id)}
                    className="text-xs font-bold text-gold-bronze hover:underline"
                  >
                    View Details →
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Synced Results List */}
      <div className="flex h-[380px] flex-col border-t border-border lg:h-[600px] lg:border-t-0 lg:border-l">
        <div className="border-b border-border bg-portal-surface-low px-4 py-3">
          <p className="text-xs font-bold uppercase tracking-wider text-foreground tabular-nums">
            Map Results ({projects.length})
          </p>
          <p className="text-[11px] text-muted-foreground">
            {geoProjects.length} pinned on map
            {geoProjects.length < projects.length
              ? ` • ${projects.length - geoProjects.length} awaiting coordinates`
              : ''}
          </p>
        </div>

        <div className="flex-1 divide-y divide-border overflow-y-auto">
          {projects.map((p) => {
            const active = highlightedId === p.id || selectedProjectId === p.id;
            return (
              <div
                key={p.id}
                onMouseEnter={() => onHighlight(p.id)}
                onMouseLeave={() => onHighlight(null)}
                onClick={() => {
                  setSelectedProjectId(p.id);
                  if (typeof p.latitude === 'number' && typeof p.longitude === 'number') {
                    setCenter({ lat: p.latitude, lng: p.longitude });
                    setZoom((z) => {
                      const next = Math.max(z, 13);
                      googleMapRef.current?.panTo({ lat: p.latitude!, lng: p.longitude! });
                      googleMapRef.current?.setZoom(next);
                      return next;
                    });
                  }
                }}
                className={cn(
                  'flex cursor-pointer items-center gap-3 p-3.5 transition-colors hover:bg-portal-surface-low/80',
                  active && 'bg-gold-tint/30',
                )}
              >
                <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-portal-surface-low">
                  {p.cover_image_url ? (
                    <img
                      src={resolveMediaUrl(p.cover_image_url)}
                      alt={p.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <Building2 className="h-5 w-5" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-foreground">{p.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.builder.name} • {p.city.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
                    <span className="font-bold tabular-nums text-foreground">
                      {formatPriceRangeInr(p.price_range.min, p.price_range.max)}
                    </span>
                    {p.distance_km !== null ? (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums text-gold-bronze">
                        <Navigation className="h-3 w-3" />
                        {p.distance_km.toFixed(1)} km
                      </span>
                    ) : null}
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0 rounded-lg text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    onViewDetails(p.id);
                  }}
                >
                  View
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
