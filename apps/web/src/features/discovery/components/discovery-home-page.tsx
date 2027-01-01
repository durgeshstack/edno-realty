'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  CarFront,
  CheckCircle2,
  Gavel,
  Home,
  LayoutGrid,
  Lock,
  Map as MapIcon,
  MapPin,
  ShieldCheck,
  Trees,
  Users,
} from 'lucide-react';
import { BellRing } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { EdnoAnimatedButton } from '@/components/common/edno-animated-button';
import { EdnoLogo } from '@/components/common/edno-logo';
import { Pagination } from '@/components/common/pagination';
import { EmptyState, ErrorState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { useUrlState } from '@/hooks/use-url-state';
import { formatProjectName } from '@/lib/utils';
import {
  fetchDiscoveryCities,
  fetchDiscoveryFilters,
  fetchDiscoveryProjects,
  fetchDiscoveryStats,
} from '../api/discovery.api';
import type {
  DiscoveryProjectCardItem,
  DiscoveryQueryParams,
  DiscoveryRadiusKm,
  DiscoverySearchOrigin,
  DiscoverySortBy,
} from '../types/discovery.types';
import { RADIUS_DROPDOWN_OPTIONS } from '../utils/format';
import {
  DiscoveryFilterBar,
  type ActiveDiscoveryFilters,
} from './discovery-filter-bar';
import { DiscoveryHeader } from './discovery-header';
import { FestivalPosterHost } from '@/features/festival-posters/festival-poster-host';
import { FestiveBanner } from '@/features/festive-themes/festive-banner';
import { FestiveHeroCelebration } from '@/features/festive-themes/festive-hero-celebration';
import { fetchPublicActiveAdvertisements } from '@/features/advertisements/advertisements.api';
import { HeroAdvertisementShowcase } from '@/features/advertisements/hero-advertisement-showcase';
import { useActiveFestiveCampaign } from '@/features/festive-themes/use-active-festive-campaign';
import { DiscoveryProjectCard } from './discovery-project-card';
import { PopularLocalitiesBar } from './popular-localities-bar';
import { CuratedCollectionsSection } from '@/features/curated-collections/curated-collections-section';
import { RevealOnScroll } from '@/components/common/reveal-on-scroll';
import { LocationSearchInput } from './location-search-input';
import { buildProjectDetailHref } from '@/features/property-detail/utils/slug';

const BuilderOnboardingDrawer = dynamic(
  () => import('./builder-onboarding-drawer').then((mod) => mod.BuilderOnboardingDrawer),
  { ssr: false },
);
const DiscoveryMapView = dynamic(
  () => import('./discovery-map-view').then((mod) => mod.DiscoveryMapView),
  { ssr: false },
);
const PropertyAlertModal = dynamic(
  () => import('@/features/property-alerts/property-alert-modal').then((mod) => mod.PropertyAlertModal),
  { ssr: false },
);
const EnquiryModal = dynamic(
  () => import('./enquiry-modal').then((mod) => mod.EnquiryModal),
  { ssr: false },
);
const ProjectDetailDrawer = dynamic(
  () => import('./project-detail-drawer').then((mod) => mod.ProjectDetailDrawer),
  { ssr: false },
);
const EnquiryOtpModal = dynamic(
  () => import('@/features/customer-enquiry/components/enquiry-otp-modal').then((mod) => mod.EnquiryOtpModal),
  { ssr: false },
);
import { captureReferralCodeFromUrl } from '@/features/customer-enquiry/utils/referral';
import {
  detectActiveUserCity,
  SELECTED_CITY_STORAGE_KEY,
} from '../utils/detect-user-city';

const NEXT_RADIUS_MAP: Record<DiscoveryRadiusKm, DiscoveryRadiusKm | null> = {
  1: 5,
  5: 10,
  10: 20,
  20: 50,
  50: null,
};

function parsePositiveInt(val: string | null): number | null {
  if (!val) return null;
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function parseFiniteNum(val: string | null): number | null {
  if (!val) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function parseRadius(val: string | null): DiscoveryRadiusKm | null {
  if (!val) return null;
  const n = Number(val);
  if (n === 1 || n === 5 || n === 10 || n === 20 || n === 50) return n;
  return null;
}

function parseSortBy(val: string | null): DiscoverySortBy {
  if (
    val === 'relevance' ||
    val === 'price_low' ||
    val === 'price_high' ||
    val === 'newest' ||
    val === 'name'
  ) {
    return val;
  }
  return 'relevance';
}

function ProjectCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <div className="h-48 animate-pulse bg-muted" />
      <div className="space-y-2.5 p-5">
        <div className="flex justify-between">
          <div className="h-3 w-28 animate-pulse rounded bg-muted" />
          <div className="h-4 w-16 animate-pulse rounded-full bg-muted" />
        </div>
        <div className="h-5 w-3/4 animate-pulse rounded bg-muted" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
        <div className="flex justify-between border-t border-border pt-3">
          <div className="h-3 w-24 animate-pulse rounded bg-muted" />
          <div className="h-5 w-28 animate-pulse rounded bg-muted" />
        </div>
      </div>
      <div className="flex justify-between border-t border-border bg-portal-surface-low/60 px-5 py-3">
        <div className="h-3 w-20 animate-pulse rounded bg-muted" />
        <div className="h-3 w-20 animate-pulse rounded bg-muted" />
        <div className="h-3 w-16 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}

export function DiscoveryHomePage() {
  const router = useRouter();
  const { searchParams, setParams } = useUrlState();

  // Derive shareable discovery state directly from URL search params
  const cityId = parsePositiveInt(searchParams.get('city_id'));
  const urlQuery = searchParams.get('q') ?? '';
  const lat = parseFiniteNum(searchParams.get('lat'));
  const lng = parseFiniteNum(searchParams.get('lng'));
  const originName = searchParams.get('origin') ?? '';
  const placeId = searchParams.get('place_id') ?? '';
  const hasOrigin = lat !== null && lng !== null;

  const origin = React.useMemo<DiscoverySearchOrigin | null>(() => {
    if (!hasOrigin || lat === null || lng === null) return null;
    return {
      display_name: originName || null,
      latitude: lat,
      longitude: lng,
      place_id: placeId || null,
    };
  }, [hasOrigin, lat, lng, originName, placeId]);

  const filters = React.useMemo<ActiveDiscoveryFilters>(
    () => ({
      category: searchParams.get('category'),
      subCategory: searchParams.get('sub_category'),
      projectType: searchParams.get('project_type'),
      propertyType: searchParams.get('property_type'),
      bhk: searchParams.get('bhk'),
      builderId: parsePositiveInt(searchParams.get('builder_id')),
      minPrice: parseFiniteNum(searchParams.get('min_price')),
      maxPrice: parseFiniteNum(searchParams.get('max_price')),
      radiusKm: hasOrigin ? (parseRadius(searchParams.get('radius_km')) ?? null) : null,
      sortBy: parseSortBy(searchParams.get('sort_by')),
    }),
    [hasOrigin, searchParams],
  );

  const page = Math.max(1, parsePositiveInt(searchParams.get('page')) ?? 1);
  const viewMode: 'list' | 'map' = searchParams.get('view') === 'map' ? 'map' : 'list';

  // Local input text synced from URL so typing stays instantaneous
  const [searchText, setSearchText] = React.useState(originName || urlQuery);
  React.useEffect(() => {
    setSearchText(originName || urlQuery);
  }, [originName, urlQuery]);

  // UI state for drawers/modals/map highlight
  const [highlightedProjectId, setHighlightedProjectId] = React.useState<number | null>(null);
  const [detailProjectId, setDetailProjectId] = React.useState<number | null>(null);
  const [detailOpen, setDetailOpen] = React.useState(false);
  const [enquiryOpen, setEnquiryOpen] = React.useState(false);
  const [builderOnboardingOpen, setBuilderOnboardingOpen] = React.useState(false);
  const [propertyAlertOpen, setPropertyAlertOpen] = React.useState(false);
  const [enquiryContext, setEnquiryContext] = React.useState<{
    label: string;
    cityId?: number;
  }>({ label: 'National Advisory Desk' });
  const [otpEnquiryProject, setOtpEnquiryProject] = React.useState<{
    id: number;
    name: string;
  } | null>(null);
  const [otpEnquiryOpen, setOtpEnquiryOpen] = React.useState(false);
  const [heroParallax, setHeroParallax] = React.useState({ rx: 0, ry: 0, scale: 1 });
  const festiveCampaign = useActiveFestiveCampaign();
  const activeAdsQuery = useQuery({
    queryKey: ['public', 'advertisements-active', cityId ?? 'pan-india'],
    queryFn: () => fetchPublicActiveAdvertisements(cityId),
    staleTime: 60 * 1000,
  });
  const activeHeroAds = React.useMemo(
    () =>
      (activeAdsQuery.data ?? []).filter(
        (ad) =>
          (ad.ad_type === 'video' && Boolean(ad.video_url)) ||
          (ad.ad_type === 'carousel' && ad.slides.length > 0),
      ),
    [activeAdsQuery.data],
  );

  // Capture partner referral code (?ref=CODE) into 30-day cookie on arrival
  React.useEffect(() => {
    captureReferralCodeFromUrl();
  }, []);

  // Server queries (guest public endpoints)
  const citiesQuery = useQuery({
    queryKey: ['discovery', 'cities'],
    queryFn: fetchDiscoveryCities,
    staleTime: 5 * 60 * 1000,
  });

  const statsQuery = useQuery({
    queryKey: ['discovery', 'stats'],
    queryFn: fetchDiscoveryStats,
    staleTime: 5 * 60 * 1000,
  });

  const filtersQuery = useQuery({
    queryKey: ['discovery', 'filters', cityId ?? 'all'],
    queryFn: () => fetchDiscoveryFilters(cityId ?? undefined),
    staleTime: 5 * 60 * 1000,
  });

  const projectsQueryParams = React.useMemo<DiscoveryQueryParams>(
    () => ({
      city_id: cityId ?? undefined,
      q: hasOrigin ? undefined : urlQuery.trim() || undefined,
      latitude: hasOrigin ? (lat as number) : undefined,
      longitude: hasOrigin ? (lng as number) : undefined,
      origin_name: hasOrigin && originName ? originName : undefined,
      place_id: hasOrigin && placeId ? placeId : undefined,
      radius_km: hasOrigin ? (filters.radiusKm ?? undefined) : undefined,
      category: filters.category ?? undefined,
      sub_category: filters.subCategory ?? undefined,
      project_type: filters.projectType ?? undefined,
      property_type: filters.propertyType ?? undefined,
      bhk: filters.bhk ?? undefined,
      min_price: filters.minPrice ?? undefined,
      max_price: filters.maxPrice ?? undefined,
      builder_id: filters.builderId ?? undefined,
      sort_by: filters.sortBy,
      page,
      limit: 20,
    }),
    [cityId, filters, hasOrigin, lat, lng, originName, page, placeId, urlQuery],
  );

  const projectsQuery = useQuery({
    queryKey: ['discovery', 'projects', projectsQueryParams],
    queryFn: () => fetchDiscoveryProjects(projectsQueryParams),
    staleTime: 60 * 1000,
  });

  const cities = citiesQuery.data ?? [];
  const stats = statsQuery.data;
  const projects = projectsQuery.data?.results ?? [];
  const pagination = projectsQuery.data?.pagination;
  const activeCity = cities.find((c) => c.id === cityId) ?? null;

  // Apply saved city preference or auto-detect visitor's city once on initial load
  const cityAutoInitRef = React.useRef(false);
  React.useEffect(() => {
    if (cityAutoInitRef.current || cities.length === 0) return;
    cityAutoInitRef.current = true;

    // URL param always wins if already present
    if (searchParams.get('city_id')) return;

    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(SELECTED_CITY_STORAGE_KEY);
    } catch {
      saved = null;
    }

    if (saved !== null) {
      if (saved === 'all') return;
      const savedId = parsePositiveInt(saved);
      if (savedId && cities.some((c) => c.id === savedId)) {
        setParams({ city_id: savedId }, true);
      }
      return;
    }

    let cancelled = false;
    void detectActiveUserCity(cities).then((matched) => {
      if (cancelled || !matched) return;
      setParams({ city_id: matched.id }, true);
    });

    return () => {
      cancelled = true;
    };
  }, [cities, searchParams, setParams]);

  const scrollToResults = () => {
    const el = document.getElementById('projects');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCityChange = (nextCityId: number | null) => {
    try {
      window.localStorage.setItem(
        SELECTED_CITY_STORAGE_KEY,
        nextCityId ? String(nextCityId) : 'all',
      );
    } catch {
      // ignore storage errors
    }
    setParams({ city_id: nextCityId, builder_id: null, page: 1 });
  };

  const handleOriginSelect = (nextOrigin: DiscoverySearchOrigin) => {
    const defaultRadius = filters.radiusKm ?? 5;
    setParams({
      lat: nextOrigin.latitude,
      lng: nextOrigin.longitude,
      origin: nextOrigin.display_name ?? null,
      place_id: nextOrigin.place_id ?? null,
      radius_km: defaultRadius,
      q: null,
      page: 1,
    });
    scrollToResults();
  };

  const handleOriginClear = () => {
    setParams({
      lat: null,
      lng: null,
      origin: null,
      place_id: null,
      radius_km: null,
      page: 1,
    });
  };

  const handleFilterChange = (updates: Partial<ActiveDiscoveryFilters>) => {
    const urlUpdates: Record<string, string | number | null> = { page: 1 };
    if ('category' in updates) urlUpdates.category = updates.category ?? null;
    if ('subCategory' in updates) urlUpdates.sub_category = updates.subCategory ?? null;
    if ('projectType' in updates) urlUpdates.project_type = updates.projectType ?? null;
    if ('propertyType' in updates) urlUpdates.property_type = updates.propertyType ?? null;
    if ('bhk' in updates) urlUpdates.bhk = updates.bhk ?? null;
    if ('builderId' in updates) urlUpdates.builder_id = updates.builderId ?? null;
    if ('minPrice' in updates) urlUpdates.min_price = updates.minPrice ?? null;
    if ('maxPrice' in updates) urlUpdates.max_price = updates.maxPrice ?? null;
    if ('radiusKm' in updates) urlUpdates.radius_km = updates.radiusKm ?? null;
    if ('sortBy' in updates) urlUpdates.sort_by = updates.sortBy ?? null;
    setParams(urlUpdates);
  };

  const handleClearAll = () => {
    setSearchText('');
    setParams({
      q: null,
      lat: null,
      lng: null,
      origin: null,
      place_id: null,
      radius_km: null,
      category: null,
      sub_category: null,
      project_type: null,
      property_type: null,
      bhk: null,
      builder_id: null,
      min_price: null,
      max_price: null,
      sort_by: null,
      page: 1,
    });
  };

  const handleHeroSearchSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!hasOrigin) {
      setParams({
        q: searchText.trim() || null,
        page: 1,
      });
    }
    scrollToResults();
  };

  const openProjectDetail = (projectId: number) => {
    const matched = projects.find((p) => p.id === projectId);
    if (matched) {
      router.push(buildProjectDetailHref(matched.id, matched.name, origin));
      return;
    }
    setDetailProjectId(projectId);
    setDetailOpen(true);
  };

  const openEnquiry = (label: string, targetCityId?: number) => {
    setEnquiryContext({ label, cityId: targetCityId ?? cityId ?? undefined });
    setEnquiryOpen(true);
  };

  const handleEnquireFromCard = (project: DiscoveryProjectCardItem) => {
    setOtpEnquiryProject({ id: project.id, name: formatProjectName(project.name) });
    setOtpEnquiryOpen(true);
  };

  const handleQuickCategory = (projectType?: string, propertyType?: string) => {
    setParams({
      project_type: projectType ?? null,
      property_type: propertyType ?? null,
      page: 1,
    });
    scrollToResults();
  };

  const hasAnyActiveFilter =
    Boolean(urlQuery) ||
    hasOrigin ||
    Boolean(filters.category) ||
    Boolean(filters.subCategory) ||
    Boolean(filters.projectType) ||
    Boolean(filters.propertyType) ||
    Boolean(filters.bhk) ||
    Boolean(filters.builderId) ||
    filters.minPrice !== null ||
    filters.maxPrice !== null;

  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setHeroParallax({
      rx: Number((-ny * 2.2).toFixed(2)),
      ry: Number((nx * 2.6).toFixed(2)),
      scale: 1.04,
    });
  };

  const nextRadius =
    filters.radiusKm && filters.radiusKm in NEXT_RADIUS_MAP
      ? NEXT_RADIUS_MAP[filters.radiusKm]
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-portal-surface text-foreground">
      <FestivalPosterHost />
      <DiscoveryHeader
        cities={cities}
        selectedCityId={cityId}
        onCityChange={(id) => {
          handleCityChange(id);
          scrollToResults();
        }}
        onQuickTypeSelect={handleQuickCategory}
        onOpenCallback={() => openEnquiry('National Advisory Desk')}
      />

      <main className="flex-1">
        {/* Editorial Hero Section — replaced by rotating Ads when active */}
        {(() => {
          const heroSearchForm = (
            <form
              onSubmit={handleHeroSearchSubmit}
              className="relative z-20 grid grid-cols-1 items-start gap-3 rounded-md border border-border/80 bg-card/95 p-4 shadow-lg backdrop-blur-md md:grid-cols-12 md:gap-3.5 md:p-5"
            >
              <div className={`space-y-1.5 ${hasOrigin ? 'md:col-span-8' : 'md:col-span-10'}`}>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Location
                </label>
                <LocationSearchInput
                  queryValue={searchText}
                  onQueryChange={setSearchText}
                  origin={origin}
                  onOriginSelect={handleOriginSelect}
                  onOriginClear={handleOriginClear}
                  selectedCityId={cityId}
                  onSubmitSearch={() => handleHeroSearchSubmit()}
                />
              </div>

              {hasOrigin ? (
                <div className="space-y-1.5 md:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Distance
                  </label>
                  <StaticDropdown
                    options={RADIUS_DROPDOWN_OPTIONS}
                    value={filters.radiusKm ? String(filters.radiusKm) : 'any'}
                    onChange={(val) => {
                      if (!val || Array.isArray(val) || val === 'any') {
                        handleFilterChange({ radiusKm: null });
                        return;
                      }
                      handleFilterChange({ radiusKm: Number(val) as DiscoveryRadiusKm });
                    }}
                    searchable={false}
                    clearable={false}
                    className="h-10 rounded-lg border-gold/70 bg-gold-tint/30 text-sm font-medium"
                  />
                </div>
              ) : null}

              <div className="space-y-1.5 md:col-span-2">
                <span
                  aria-hidden="true"
                  className="hidden text-[11px] font-bold uppercase tracking-wider text-transparent select-none md:block"
                >
                  Action
                </span>
                <EdnoAnimatedButton type="submit" action="search" className="w-full">
                  Explore
                </EdnoAnimatedButton>
              </div>
            </form>
          );

          if (activeHeroAds.length > 0) {
            return (
              <HeroAdvertisementShowcase
                ads={activeHeroAds}
                overlayContent={heroSearchForm}
              />
            );
          }

          return (
            <section
              onPointerMove={handleHeroPointerMove}
              onPointerLeave={() => setHeroParallax({ rx: 0, ry: 0, scale: 1 })}
              className="relative z-20 flex min-h-[540px] flex-col justify-end bg-slate-950 pt-20 pb-10 md:min-h-[580px] md:pb-12"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden transition-transform duration-500 ease-out"
                style={{
                  transform: `perspective(1200px) rotateX(${heroParallax.rx}deg) rotateY(${heroParallax.ry}deg) scale(${heroParallax.scale})`,
                }}
              >
                <img
                  src="/images/hero-building.jpg"
                  alt="Modern luxury residential architecture"
                  className="h-full w-full object-cover opacity-85"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#090D16]/35 via-[#090D16]/60 to-[#090D16]/95"
                />
              </div>

              <FestiveHeroCelebration campaign={festiveCampaign} />

              <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-col gap-8 px-4 md:px-6 lg:px-8">
                <div className="max-w-3xl space-y-4">
                  <div className="edno-animate-enter inline-flex items-center gap-2 rounded-full border border-[#1E293B] bg-[#0F1623]/90 px-3 py-1 text-[#34D399] backdrop-blur-sm">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" aria-hidden="true" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider">
                      {activeCity
                        ? `Dual-Verified ${activeCity.name} Inventory`
                        : 'Dual-Verified Pan-India Inventory'}
                    </span>
                  </div>
                  <FestiveBanner campaign={festiveCampaign} placement="hero_badge" />

                  <h1 className="edno-animate-enter edno-stagger-1 text-3xl font-bold leading-[1.15] tracking-tight text-[#F8FAFC] sm:text-5xl lg:text-[50px]">
                    {activeCity
                      ? `Discover Verified Homes & Commercial Spaces Across ${activeCity.name}`
                      : 'Discover Verified Homes & Commercial Spaces Across India'}
                  </h1>

                  <p className="edno-animate-enter edno-stagger-2 max-w-2xl text-sm leading-relaxed text-[#CBD5E1] md:text-base">
                    RERA-aligned residential estates, bespoke villas, and Grade-A commercial spaces.
                    Search by location, radius, or city openly with zero forced login.
                  </p>

                  {stats ? (
                    <div className="edno-animate-enter edno-stagger-3 flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-[#F8FAFC] tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-[#93C5FD]" />
                        {stats.total_published_projects} Published Projects
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-[#93C5FD]" />
                        {stats.total_cities} Active {stats.total_cities === 1 ? 'City' : 'Cities'}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-[#34D399]" />
                        {stats.total_builders} Verified Builders
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Home className="h-3.5 w-3.5 text-[#93C5FD]" />
                        {stats.total_available_units.toLocaleString('en-IN')} Available Units
                      </span>
                    </div>
                  ) : null}
                </div>

                {/* Floating Frosted-Glass Smart Search Bar */}
                {heroSearchForm}
              </div>
            </section>
          );
        })()}

        {/* Trust & Transparency Strip */}
        <section
          aria-label="Platform guarantees"
          className="relative z-10 border-b border-border bg-surface-low"
        >
          <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-6 px-4 py-5 sm:grid-cols-2 md:px-6 lg:grid-cols-4 lg:px-8">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-emerald-badge-foreground" />
              <div>
                <h2 className="text-sm font-semibold text-foreground">Dual-Verified Inventory</h2>
                <p className="text-[13px] text-muted-foreground">
                  Maker-checker audit on every published listing.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Gavel className="mt-0.5 h-[18px] w-[18px] shrink-0 text-indigo-badge-foreground" />
              <div>
                <h2 className="text-sm font-semibold text-foreground">RERA-Aligned Listings</h2>
                <p className="text-[13px] text-muted-foreground">
                  Public State RERA IDs &amp; title checks.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-[18px] w-[18px] shrink-0 text-emerald-badge-foreground" />
              <div>
                <h2 className="text-sm font-semibold text-foreground">Zero Portal Payment Risk</h2>
                <p className="text-[13px] text-muted-foreground">
                  No online fees: finalized at builder office.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CarFront className="mt-0.5 h-[18px] w-[18px] shrink-0 text-indigo-badge-foreground" />
              <div>
                <h2 className="text-sm font-semibold text-foreground">Dedicated Site Visit Support</h2>
                <p className="text-[13px] text-muted-foreground">
                  Guided property tours with our city team.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Main Discovery Results Section */}
        <FestiveBanner campaign={festiveCampaign} placement="promo_card" />
        <section
          id="projects"
          className="mx-auto max-w-[1360px] scroll-mt-16 px-4 py-12 md:px-6 md:py-16 lg:px-8"
        >
          <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                  {activeCity ? `${activeCity.name} Verified Collection` : 'Pan-India Curated Collection'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-tint px-2 py-0.5 text-[11px] font-bold text-emerald-tint-foreground">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Guest Browse • No Login
                </span>
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                {origin?.display_name
                  ? `Projects near ${origin.display_name}`
                  : activeCity
                    ? `Verified Projects in ${activeCity.name}`
                    : 'Featured Verified Projects'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium tabular-nums text-muted-foreground">
                {projectsQuery.isLoading
                  ? 'Searching projects...'
                  : `${pagination?.total ?? 0} ${(pagination?.total ?? 0) === 1 ? 'project' : 'projects'} found`}
                {activeCity ? ` • ${activeCity.name}` : ''}
                {hasOrigin && filters.radiusKm ? ` • Within ${filters.radiusKm} km` : ''}
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPropertyAlertOpen(true)}
                className="h-8 gap-1.5 rounded-full border-gold/60 text-xs font-semibold text-foreground hover:border-gold hover:bg-muted"
              >
                <BellRing className="h-3.5 w-3.5 text-gold-bronze" />
                Get Alerts
              </Button>

              {/* List / Map Toggle */}
              <div
                role="group"
                aria-label="View mode"
                className="inline-flex items-center rounded-lg border border-border bg-card p-0.5 shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => setParams({ view: 'list' })}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === 'list'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setParams({ view: 'map' })}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === 'map'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  Map
                </button>
              </div>
            </div>
          </div>

          <div className="mb-6">
            <DiscoveryFilterBar
              filtersData={filtersQuery.data ?? null}
              filters={filters}
              hasOrigin={hasOrigin}
              onChange={handleFilterChange}
              onClearAll={handleClearAll}
            />
          </div>

          {/* Results area */}
          {projectsQuery.isError ? (
            <ErrorState
              title="Unable to load projects"
              description={
                projectsQuery.error instanceof Error &&
                projectsQuery.error.message.toLowerCase().includes('too many')
                  ? 'Too many requests. Please wait a moment and try again.'
                  : 'We could not reach the discovery service. Please try again.'
              }
              onRetry={() => void projectsQuery.refetch()}
            />
          ) : projectsQuery.isLoading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <ProjectCardSkeleton key={i} />
              ))}
            </div>
          ) : projects.length === 0 ? (
            hasOrigin && filters.radiusKm ? (
              <EmptyState
                icon={<MapPin className="h-6 w-6 text-gold" />}
                title={`No projects within ${filters.radiusKm} km`}
                description="Try expanding your search radius or clearing filters to explore more verified listings."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleFilterChange({ radiusKm: nextRadius })}
                    >
                      {nextRadius ? `Expand to ${nextRadius} km` : 'Search Any Distance'}
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={handleClearAll}>
                      Clear Filters
                    </Button>
                  </div>
                }
              />
            ) : hasAnyActiveFilter ? (
              <EmptyState
                icon={<Building2 className="h-6 w-6 text-muted-foreground" />}
                title="No projects match your filters"
                description="Try adjusting your budget, BHK, property type, or location search."
                action={
                  <Button type="button" size="sm" onClick={handleClearAll}>
                    Clear Filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Building2 className="h-6 w-6 text-muted-foreground" />}
                title={
                  activeCity
                    ? `No projects in ${activeCity.name} yet`
                    : 'No published projects yet'
                }
                description={
                  activeCity
                    ? 'Try switching to All Cities or check back soon as new RERA-verified listings are published.'
                    : 'New RERA-verified residential and commercial listings are being onboarded.'
                }
                action={
                  activeCity ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleCityChange(null)}
                    >
                      Browse All Cities
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openEnquiry('Early Buyer Notification')}
                    >
                      Request Callback
                    </Button>
                  )
                }
              />
            )
          ) : viewMode === 'map' ? (
            <>
              <DiscoveryMapView
                projects={projects}
                origin={origin}
                radiusKm={filters.radiusKm}
                onOriginChange={handleOriginSelect}
                onViewDetails={openProjectDetail}
                highlightedId={highlightedProjectId}
                onHighlight={setHighlightedProjectId}
                activeCityName={activeCity?.name ?? null}
              />
              <PopularLocalitiesBar
                cityName={activeCity?.name ?? null}
                projectLocations={projects.map((p) => p.location)}
                activeQuery={urlQuery}
                onSelectLocality={(locality) => {
                  setSearchText(locality);
                  setParams({
                    q: locality,
                    lat: null,
                    lng: null,
                    origin: null,
                    place_id: null,
                    radius_km: null,
                    page: 1,
                  });
                  scrollToResults();
                }}
              />
            </>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {projects.map((project) => (
                <DiscoveryProjectCard
                  key={project.id}
                  project={project}
                  highlighted={highlightedProjectId === project.id}
                  onMouseEnter={() => setHighlightedProjectId(project.id)}
                  onMouseLeave={() => setHighlightedProjectId(null)}
                  onViewDetails={openProjectDetail}
                  onEnquire={handleEnquireFromCard}
                  onScheduleVisit={openProjectDetail}
                />
              ))}
            </div>
          )}

          {pagination && pagination.total_pages > 1 ? (
            <div className="mt-8 border-t border-border pt-4">
              <Pagination
                page={pagination.current_page}
                totalPages={pagination.total_pages}
                total={pagination.total}
                onPageChange={(nextPage) => {
                  setParams({ page: nextPage });
                  scrollToResults();
                }}
              />
            </div>
          ) : null}
        </section>

        {/* Curated Signature Collections (Edno Select, Spotlight, High Demand, Originals, Prime Verdict, First Look) */}
        <CuratedCollectionsSection
          cityId={cityId}
          cityName={activeCity?.name ?? null}
          onViewProject={openProjectDetail}
        />

        {/* Project Category Showcase (Horizontal Bento Grid) */}
        <section
          id="categories"
          className="border-y border-border bg-portal-surface-low py-12 md:py-16"
        >
          <div className="mx-auto max-w-[1360px] px-4 md:px-6 lg:px-8">
            <div className="mb-8 space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                Browse by Asset Class
              </span>
              <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                Project Category Showcase
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  title: 'Flats & Apartments',
                  desc: '2, 3 & 4 BHK residences across prime metro corridors.',
                  icon: Building2,
                  projectType: 'residential',
                  propertyType: undefined,
                },
                {
                  title: 'Luxury Villas',
                  desc: 'Private courtyard estates in gated residential enclaves.',
                  icon: Home,
                  projectType: undefined,
                  propertyType: 'Villa',
                },
                {
                  title: 'Residential Plots',
                  desc: 'Clear-title gated land parcels in high-growth zones.',
                  icon: Trees,
                  projectType: undefined,
                  propertyType: 'Plot',
                },
                {
                  title: 'Commercial Spaces',
                  desc: activeCity
                    ? `Grade-A offices & high-street retail in ${activeCity.name}.`
                    : 'Grade-A offices & high-street retail across India.',
                  icon: Building2,
                  projectType: 'commercial',
                  propertyType: undefined,
                },
              ].map((cat) => {
                const Icon = cat.icon;
                return (
                  <button
                    key={cat.title}
                    type="button"
                    onClick={() => handleQuickCategory(cat.projectType, cat.propertyType)}
                    className="edno-hover-lift group flex h-full flex-col justify-between gap-6 rounded-md border border-border bg-card p-6 text-left hover:border-ring hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-11 w-11 items-center justify-center rounded-md bg-indigo-badge text-indigo-badge-foreground">
                        <Icon className="h-5 w-5" />
                      </span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-foreground">{cat.title}</h3>
                      <p className="text-[13px] leading-[18px] text-muted-foreground">{cat.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Active Cities Strip */}
        {cities.length > 0 ? (
          <section className="mx-auto max-w-[1360px] px-4 py-6 md:px-6 lg:px-8">
            <RevealOnScroll>
            <div className="edno-hover-lift flex flex-col justify-between gap-5 rounded-md border border-border bg-card px-6 py-5 md:flex-row md:items-center md:px-8">
              <div className="space-y-1">
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                  {activeCity
                    ? `Built Across ${activeCity.name}'s Prime Markets`
                    : "Built Across India's Prime Markets"}
                </h2>
                <p className="text-[13px] text-muted-foreground">
                  Every city operates with local RERA verification &amp; builder audit pipelines.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {cities.map((city) => {
                  const selected = cityId === city.id;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => {
                        handleCityChange(selected ? null : city.id);
                        scrollToResults();
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tabular-nums transition-colors ${
                        selected
                          ? 'border-brand bg-active-tint text-brand'
                          : 'border-border bg-emerald-badge text-emerald-badge-foreground hover:opacity-90'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                      {city.name} · {city.projects_count} Active
                    </button>
                  );
                })}
              </div>
            </div>
            </RevealOnScroll>
          </section>
        ) : null}

        {/* Ecosystem Callout Band */}
        <section
          id="ecosystem"
          className="mx-auto max-w-[1360px] px-4 py-12 md:px-6 md:py-16 lg:px-8"
        >
          <div className="mb-6 space-y-1 border-t border-border pt-10">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Separated Onboarding Tracks
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              Built for Developers &amp; Channel Partners
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="flex flex-col justify-between gap-6 rounded-md border border-border bg-card p-6 md:p-8">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Builder Owner Onboarding
                  </span>
                  <span className="rounded-full bg-indigo-badge px-2.5 py-0.5 text-[11px] font-semibold text-indigo-badge-foreground">
                    Single-Login Owner Portal
                  </span>
                </div>
                <h3 className="text-base font-semibold text-foreground">Builder Registration</h3>
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  Admin-verified onboarding for National, Regional &amp; Local developers with draft
                  project staging, unit-level inventory controls, and maker-checker dual
                  verification.
                </p>
                <ul className="space-y-2 pt-2 text-[13px] text-foreground">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-badge-foreground" />
                    Single-login owner account &amp; RERA dossier staging
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-badge-foreground" />
                    Unit-level inventory (Available / On Hold / Booked / Sold)
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-badge-foreground" />
                    Dual-verification sign-off for every offline office booking
                  </li>
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <Button asChild>
                  <Link href="/builders">
                    Builder Portal Sign-In
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <button
                  type="button"
                  onClick={() => setBuilderOnboardingOpen(true)}
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  Request Builder Onboarding →
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-6 rounded-md border border-border bg-card p-6 md:p-8">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Partner / Broker KYC Self-Registration
                  </span>
                  <span className="rounded-full bg-emerald-badge px-2.5 py-0.5 text-[11px] font-semibold text-emerald-badge-foreground">
                    90-Day Attribution Lock
                  </span>
                </div>
                <h3 className="text-base font-semibold text-foreground">
                  Channel Partner Registration
                </h3>
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  Self-register with PAN, RERA &amp; bank payout KYC. Submit buyer leads privately
                  with zero visibility into other partners and automated 90-day attribution
                  protection.
                </p>
                <ul className="space-y-2 pt-2 text-[13px] text-foreground">
                  <li className="flex items-center gap-2">
                    <Lock className="h-4 w-4 shrink-0 text-indigo-badge-foreground" />
                    Strict partner isolation &amp; 90-day attribution lock
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-badge-foreground" />
                    Transparent commission slabs &amp; clawback ledger
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-badge-foreground" />
                    On-demand payout requests post builder receipt
                  </li>
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <Button asChild variant="secondary">
                  <Link href="/partner-register">
                    Submit Partner KYC
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Link
                  href="/partners"
                  className="text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline"
                >
                  Partner Login →
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Architectural Footer — Dual Theme */}
      <footer className="border-t border-border bg-surface-low text-foreground">
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-10 px-4 py-14 sm:grid-cols-2 md:px-6 lg:grid-cols-12 lg:px-8">
          {/* Brand & CTA */}
          <div className="space-y-4 lg:col-span-4">
            <EdnoLogo variant="horizontal" className="h-9" />
            <p className="max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              India&apos;s dual-verified real estate discovery platform. Built for architectural
              transparency — every project is verified before listing and all bookings are
              finalized directly at the builder&apos;s office.
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gold-bronze">
              RERA-ALIGNED LISTINGS · ZERO DIRECT PORTAL PAYMENTS
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPropertyAlertOpen(true)}
                className="h-8 gap-1.5 rounded-full border-gold/60 text-xs font-semibold hover:border-gold"
              >
                <BellRing className="h-3.5 w-3.5 text-gold-bronze" />
                Get Property Alerts
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  openEnquiry(
                    activeCity ? `${activeCity.name} Advisory Desk` : 'National Advisory Desk',
                    activeCity?.id,
                  )
                }
                className="h-8 text-xs font-semibold text-foreground hover:text-gold-bronze"
              >
                Request Callback →
              </Button>
            </div>
          </div>

          {/* Explore */}
          <div className="space-y-3 text-[13px] lg:col-span-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Explore
            </h3>
            <ul className="space-y-2.5">
              <li>
                <a href="#projects" className="text-foreground transition-colors hover:text-gold-bronze">
                  All Verified Projects
                </a>
              </li>
              <li>
                <a
                  href="#curated-collections"
                  className="text-foreground transition-colors hover:text-gold-bronze"
                >
                  Signature Collections
                </a>
              </li>
              <li>
                <Link href="/news" className="text-foreground transition-colors hover:text-gold-bronze">
                  Real Estate News
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleQuickCategory('residential', undefined)}
                  className="text-left text-muted-foreground transition-colors hover:text-foreground"
                >
                  Residential Homes
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleQuickCategory('commercial', undefined)}
                  className="text-left text-muted-foreground transition-colors hover:text-foreground"
                >
                  Commercial Spaces
                </button>
              </li>
            </ul>
          </div>

          {/* Active Cities */}
          <div className="space-y-3 text-[13px] lg:col-span-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Active Cities
            </h3>
            <ul className="space-y-2.5">
              {cities.slice(0, 6).map((city) => (
                <li key={city.id}>
                  <button
                    type="button"
                    onClick={() => {
                      handleCityChange(city.id);
                      scrollToResults();
                    }}
                    className="flex items-center gap-1.5 text-left text-foreground transition-colors hover:text-gold-bronze"
                  >
                    <span>{city.name}</span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      ({city.projects_count})
                    </span>
                  </button>
                </li>
              ))}
              {cities.length === 0 ? (
                <li className="text-muted-foreground">Expanding Pan-India</li>
              ) : null}
            </ul>
          </div>

          {/* Portals */}
          <div className="space-y-3 text-[13px] lg:col-span-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Portals &amp; Access
            </h3>
            <ul className="space-y-2.5">
              <li>
                <Link href="/login" className="text-foreground transition-colors hover:text-gold-bronze">
                  Customer Sign In
                </Link>
              </li>
              <li>
                <Link href="/account" className="text-foreground transition-colors hover:text-gold-bronze">
                  My Account
                </Link>
              </li>
              <li>
                <Link href="/builders" className="text-foreground transition-colors hover:text-gold-bronze">
                  Builder Portal
                </Link>
              </li>
              <li>
                <Link href="/partners" className="text-foreground transition-colors hover:text-gold-bronze">
                  Partner Portal
                </Link>
              </li>
              <li>
                <Link
                  href="/partner-register"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Become a Partner
                </Link>
              </li>
              <li>
                <Link
                  href="/staff/login"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  Staff / Admin Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Advisory Desk */}
          <div className="space-y-3 text-[13px] lg:col-span-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              Advisory Desk
            </h3>
            <div className="space-y-2 text-muted-foreground">
              <p className="font-medium text-foreground">Jaipur HQ · Pan-India</p>
              <p className="text-xs leading-relaxed">
                Mon – Sat · 10:00 AM – 7:00 PM IST
              </p>
              <a
                href="mailto:advisory@ednorealty.com"
                className="inline-block font-medium text-gold-bronze hover:underline"
              >
                advisory@ednorealty.com
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="border-t border-border bg-card/40">
          <div className="mx-auto flex max-w-[1360px] flex-col items-center justify-between gap-3 px-4 py-5 text-xs text-muted-foreground md:flex-row md:px-6 lg:px-8">
            <p>© {new Date().getFullYear()} EDNO Realty Pvt. Ltd. All rights reserved.</p>
            <p className="text-center md:text-right">
              Disclaimer: Project details, pricing &amp; availability are subject to RERA
              registrations and builder updates.
            </p>
          </div>
        </div>
      </footer>

      {/* Project Detail Slide-Over Drawer */}
      <ProjectDetailDrawer
        projectId={detailProjectId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onEnquire={(project) => {
          setDetailOpen(false);
          openEnquiry(`${formatProjectName(project.name)} (${project.cityName})`, project.cityId);
        }}
      />

      {/* General Callback Modal (header / no project selected) */}
      <EnquiryModal
        open={enquiryOpen}
        onOpenChange={setEnquiryOpen}
        contextLabel={enquiryContext.label}
        cityId={enquiryContext.cityId}
      />

      <BuilderOnboardingDrawer
        open={builderOnboardingOpen}
        onOpenChange={setBuilderOnboardingOpen}
        cityId={cityId ?? undefined}
      />

      <PropertyAlertModal
        open={propertyAlertOpen}
        onOpenChange={setPropertyAlertOpen}
        cities={cities}
        defaultCityId={cityId}
      />

      {/* CP-03 OTP Enquiry Modal (project cards) */}
      {otpEnquiryProject ? (
        <EnquiryOtpModal
          open={otpEnquiryOpen}
          onOpenChange={setOtpEnquiryOpen}
          mode="enquiry"
          projectId={otpEnquiryProject.id}
          projectName={otpEnquiryProject.name}
        />
      ) : null}
    </div>
  );
}
