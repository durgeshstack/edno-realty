export interface GoogleLatLng {
  lat: () => number;
  lng: () => number;
}

export interface GoogleLatLngLiteral {
  lat: number;
  lng: number;
}

export interface GoogleMapsListener {
  remove: () => void;
}

export interface GoogleMapInstance {
  setCenter: (center: GoogleLatLngLiteral) => void;
  panTo: (center: GoogleLatLngLiteral) => void;
  setZoom: (zoom: number) => void;
  getZoom: () => number | undefined;
  setOptions: (options: Record<string, unknown>) => void;
  addListener: (
    eventName: string,
    handler: (event: { latLng?: GoogleLatLng | null }) => void,
  ) => GoogleMapsListener;
}

export interface GoogleMarkerInstance {
  setPosition: (position: GoogleLatLngLiteral) => void;
  setMap: (map: GoogleMapInstance | null) => void;
  setLabel: (label: unknown) => void;
  setIcon: (icon: unknown) => void;
  setZIndex: (zIndex: number) => void;
  setTitle: (title: string) => void;
  addListener: (eventName: string, handler: () => void) => GoogleMapsListener;
}

export interface GoogleCircleInstance {
  setCenter: (center: GoogleLatLngLiteral) => void;
  setRadius: (radiusMeters: number) => void;
  setMap: (map: GoogleMapInstance | null) => void;
}

export interface GoogleMapsNamespace {
  Map: new (el: HTMLElement, options: Record<string, unknown>) => GoogleMapInstance;
  Marker: new (options: Record<string, unknown>) => GoogleMarkerInstance;
  Circle: new (options: Record<string, unknown>) => GoogleCircleInstance;
  Size: new (width: number, height: number) => unknown;
  Point: new (x: number, y: number) => unknown;
  SymbolPath: { CIRCLE: number };
  event: {
    clearInstanceListeners: (instance: unknown) => void;
  };
}

declare global {
  interface Window {
    google?: {
      maps?: GoogleMapsNamespace;
    };
    __ednoGoogleMapsPromise?: Promise<GoogleMapsNamespace | null>;
  }
}

export function getGoogleMapsApiKey(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? '').trim();
}

export function hasGoogleMapsKey(): boolean {
  return getGoogleMapsApiKey().length > 0;
}

export function loadGoogleMaps(): Promise<GoogleMapsNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);

  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) return Promise.resolve(null);

  if (window.__ednoGoogleMapsPromise) return window.__ednoGoogleMapsPromise;

  window.__ednoGoogleMapsPromise = new Promise<GoogleMapsNamespace | null>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-edno-google-maps="true"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google?.maps ?? null));
      existing.addEventListener('error', () => resolve(null));
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places&v=weekly`;
    script.async = true;
    script.defer = true;
    script.dataset.ednoGoogleMaps = 'true';
    script.onload = () => resolve(window.google?.maps ?? null);
    script.onerror = () => {
      window.__ednoGoogleMapsPromise = undefined;
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return window.__ednoGoogleMapsPromise;
}

export const GOOGLE_MAPS_DARK_STYLES = [
  { elementType: 'geometry', stylers: [{ color: '#1b2029' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1b2029' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8d99ae' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2b3342' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#1f2530' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#111827' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1e2c26' }] },
];
