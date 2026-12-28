'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  CarFront,
  CheckCircle2,
  Gavel,
  History,
  Home,
  LayoutGrid,
  Lock,
  Map as MapIcon,
  MapPin,
  Search,
  ShieldCheck,
  Trees,
  Users,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { EdnoLogo } from '@/components/common/edno-logo';
import { Pagination } from '@/components/common/pagination';
import { EmptyState, ErrorState } from '@/components/common/states';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { useUrlState } from '@/hooks/use-url-state';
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
import { BuilderOnboardingDrawer } from './builder-onboarding-drawer';
import { DiscoveryHeader } from './discovery-header';
import { DiscoveryMapView } from './discovery-map-view';
import { DiscoveryProjectCard } from './discovery-project-card';
import { EnquiryModal } from './enquiry-modal';
import { LocationSearchInput } from './location-search-input';
import { ProjectDetailDrawer } from './project-detail-drawer';
import { buildProjectDetailHref } from '@/features/property-detail/utils/slug';
import { EnquiryOtpModal } from '@/features/customer-enquiry/components/enquiry-otp-modal';
import { captureReferralCodeFromUrl } from '@/features/customer-enquiry/utils/referral';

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

  const scrollToResults = () => {
    const el = document.getElementById('projects');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCityChange = (nextCityId: number | null) => {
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
    setOtpEnquiryProject({ id: project.id, name: project.name });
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
    Boolean(filters.projectType) ||
    Boolean(filters.propertyType) ||
    Boolean(filters.bhk) ||
    Boolean(filters.builderId) ||
    filters.minPrice !== null ||
    filters.maxPrice !== null;

  const cityOptions = React.useMemo(
    () => [
      { value: 'all', label: 'All Cities (Pan-India)' },
      ...cities.map((c) => ({
        value: String(c.id),
        label: `${c.name} (${c.projects_count})`,
      })),
    ],
    [cities],
  );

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
        {/* Editorial Hero Section */}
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
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-slate-950/40"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/40 to-transparent"
            />
          </div>

          <div className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 md:px-6 lg:px-8">
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-2 rounded-sm bg-emerald-tint px-3 py-1 text-emerald-tint-foreground">
                <ShieldCheck className="h-4 w-4" />
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  Dual-Verified Pan-India Inventory
                </span>
              </div>

              <h1 className="text-3xl font-bold leading-[1.12] tracking-tight text-white drop-shadow-sm sm:text-5xl lg:text-[54px]">
                Discover Verified Homes &amp; Commercial Spaces Across India
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-white/90 drop-shadow-sm md:text-lg">
                RERA-aligned residential estates, bespoke villas, and Grade-A commercial spaces.
                Search by location, radius, or city openly with zero forced login.
              </p>

              {stats ? (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-medium text-white/90 drop-shadow-sm tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-gold" />
                    {stats.total_published_projects} Published Projects
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-gold" />
                    {stats.total_cities} Active {stats.total_cities === 1 ? 'City' : 'Cities'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-gold" />
                    {stats.total_builders} Verified Builders
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Home className="h-3.5 w-3.5 text-gold" />
                    {stats.total_available_units.toLocaleString('en-IN')} Available Units
                  </span>
                </div>
              ) : null}
            </div>

            {/* Floating Frosted-Glass Smart Search Bar */}
            <form
              onSubmit={handleHeroSearchSubmit}
              className="relative z-20 grid grid-cols-1 items-end gap-3 rounded-2xl border border-border/80 bg-card/95 p-4 shadow-2xl backdrop-blur-md md:grid-cols-12 md:gap-3.5 md:p-5"
            >
              <div className="space-y-1.5 md:col-span-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  City
                </label>
                <StaticDropdown
                  options={cityOptions}
                  value={cityId ? String(cityId) : 'all'}
                  onChange={(val) => {
                    if (!val || Array.isArray(val) || val === 'all') {
                      handleCityChange(null);
                      return;
                    }
                    const parsed = Number(val);
                    handleCityChange(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
                  }}
                  clearable={false}
                  searchable={cities.length > 5}
                  placeholder="All Cities"
                  className="h-10 rounded-lg border-border bg-card text-sm"
                />
              </div>

              <div className="space-y-1.5 md:col-span-5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Location, Project, or Builder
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
              ) : (
                <div className="space-y-1.5 md:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Project Type
                  </label>
                  <StaticDropdown
                    options={[
                      { value: 'all', label: 'All Types' },
                      { value: 'residential', label: 'Residential' },
                      { value: 'commercial', label: 'Commercial' },
                    ]}
                    value={filters.projectType ?? 'all'}
                    onChange={(val) =>
                      handleFilterChange({
                        projectType:
                          !val || Array.isArray(val) || val === 'all' ? null : String(val),
                      })
                    }
                    searchable={false}
                    clearable={false}
                    className="h-10 rounded-lg border-border bg-card text-sm"
                  />
                </div>
              )}

              <div className="md:col-span-2">
                <Button type="submit" className="h-10 w-full rounded-lg text-sm font-semibold">
                  <Search className="h-4 w-4" />
                  Explore
                </Button>
              </div>
            </form>
          </div>
        </section>

        {/* Trust & Transparency Strip */}
        <section
          aria-label="Trust and Transparency Guarantees"
          className="relative z-10 border-b border-border bg-portal-surface-low"
        >
          <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-6 px-4 py-6 sm:grid-cols-2 md:px-6 lg:grid-cols-4 lg:px-8">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-verified" />
              <div>
                <h2 className="text-sm font-bold text-foreground">Dual-Verified Inventory</h2>
                <p className="text-xs text-muted-foreground">
                  Maker-checker audit on every published listing.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Gavel className="mt-0.5 h-5 w-5 shrink-0 text-emerald-verified" />
              <div>
                <h2 className="text-sm font-bold text-foreground">RERA-Aligned Listings</h2>
                <p className="text-xs text-muted-foreground">
                  Public State RERA IDs &amp; title checks.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-gold-bronze" />
              <div>
                <h2 className="text-sm font-bold text-foreground">Zero Portal Payment Risk</h2>
                <p className="text-xs text-muted-foreground">
                  No online fees; finalized at builder office.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <CarFront className="mt-0.5 h-5 w-5 shrink-0 text-gold-bronze" />
              <div>
                <h2 className="text-sm font-bold text-foreground">Dedicated Site Visit Support</h2>
                <p className="text-xs text-muted-foreground">
                  Guided property tours with our city team.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Main Discovery Results Section */}
        <section
          id="projects"
          className="mx-auto max-w-[1280px] scroll-mt-16 px-4 py-12 md:px-6 md:py-16 lg:px-8"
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
            <DiscoveryMapView
              projects={projects}
              origin={origin}
              radiusKm={filters.radiusKm}
              onOriginChange={handleOriginSelect}
              onViewDetails={openProjectDetail}
              highlightedId={highlightedProjectId}
              onHighlight={setHighlightedProjectId}
            />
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

        {/* Project Category Showcase (Horizontal Bento Grid) */}
        <section
          id="categories"
          className="border-y border-border bg-portal-surface-low py-12 md:py-16"
        >
          <div className="mx-auto max-w-[1280px] px-4 md:px-6 lg:px-8">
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
                  desc: 'Grade-A offices & high-street retail across India.',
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
                    className="flex h-full flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-5 text-left shadow-card transition-colors hover:border-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-tint/60 text-gold-bronze">
                        <Icon className="h-5 w-5" />
                      </span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-bold text-foreground">{cat.title}</h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">{cat.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Active Cities Strip */}
        {cities.length > 0 ? (
          <section className="mx-auto max-w-[1280px] border-b border-border px-4 py-10 md:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div className="space-y-1">
                <h2 className="text-xl font-bold tracking-tight text-foreground">
                  Built Across India&apos;s Prime Markets
                </h2>
                <p className="text-sm text-muted-foreground">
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
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-emerald-tint text-emerald-tint-foreground hover:opacity-90'
                      }`}
                    >
                      {city.name} • {city.projects_count}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        ) : null}

        {/* Ecosystem Callout Band */}
        <section
          id="ecosystem"
          className="mx-auto max-w-[1280px] px-4 py-12 md:px-6 md:py-16 lg:px-8"
        >
          <div className="mb-8 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
              Separated Onboarding Tracks
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
              Builder Owner Portal vs. Partner KYC Desk
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="flex flex-col justify-between gap-6 rounded-2xl border border-border bg-card p-6 shadow-card transition-colors hover:border-gold md:p-7">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                    Builder Owner Onboarding
                  </span>
                  <span className="rounded-sm bg-gold-tint px-2.5 py-0.5 text-[11px] font-semibold text-gold-tint-foreground">
                    Single-Login Owner Portal
                  </span>
                </div>
                <h3 className="text-xl font-bold text-foreground">Builder Registration</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Admin-verified onboarding for National, Regional &amp; Local developers with draft
                  project staging, unit-level inventory controls, and maker-checker dual
                  verification.
                </p>
                <ul className="space-y-2 border-t border-border pt-3 text-sm text-foreground">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-gold-bronze" />
                    Single-login owner account &amp; RERA dossier staging
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-gold-bronze" />
                    Unit-level inventory (Available / On Hold / Booked / Sold)
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-verified" />
                    Dual-verification sign-off for every offline office booking
                  </li>
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button asChild>
                  <Link href="/login">
                    Builder Portal Sign-In
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <button
                  type="button"
                  onClick={() => setBuilderOnboardingOpen(true)}
                  className="text-xs font-semibold text-gold-bronze hover:underline"
                >
                  Request Builder Onboarding →
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-6 rounded-2xl border border-border bg-portal-surface-low p-6 shadow-card transition-colors hover:border-gold md:p-7">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-verified">
                    Partner / Broker KYC Self-Registration
                  </span>
                  <span className="rounded-sm bg-emerald-tint px-2.5 py-0.5 text-[11px] font-semibold text-emerald-tint-foreground">
                    90-Day Attribution Lock
                  </span>
                </div>
                <h3 className="text-xl font-bold text-foreground">Channel Partner Registration</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Self-register with PAN, RERA &amp; bank payout KYC. Submit buyer leads privately
                  with zero visibility into other partners and automated 90-day attribution
                  protection.
                </p>
                <ul className="space-y-2 border-t border-border pt-3 text-sm text-foreground">
                  <li className="flex items-center gap-2">
                    <Lock className="h-4 w-4 shrink-0 text-emerald-verified" />
                    Strict partner isolation &amp; 90-day attribution lock
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-gold-bronze" />
                    Transparent commission slabs &amp; clawback ledger
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-gold-bronze" />
                    On-demand payout requests post builder receipt
                  </li>
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button asChild variant="outline" className="bg-card">
                  <Link href="/partner-register">
                    Submit Partner KYC
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Link
                  href="/login"
                  className="text-xs font-semibold text-muted-foreground hover:text-gold-bronze"
                >
                  Partner Login →
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 rounded-2xl border border-border bg-card px-6 py-4 shadow-card md:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold-bronze" />
              <div>
                <p className="text-sm font-bold text-foreground">Role-Scoped Isolation</p>
                <p className="text-xs text-muted-foreground">
                  Super Admin, City Admin, Builder, Partner &amp; CRM permissions strictly enforced.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
              <div>
                <p className="text-sm font-bold text-foreground">90-Day Attribution Lock</p>
                <p className="text-xs text-muted-foreground">
                  Priority: Partner &gt; Company &gt; Marketing &gt; Portal &gt; Walk-in.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <History className="mt-0.5 h-4 w-4 shrink-0 text-gold-bronze" />
              <div>
                <p className="text-sm font-bold text-foreground">Immutable Audit Trail</p>
                <p className="text-xs text-muted-foreground">
                  Tamper-evident logs for every booking, transfer &amp; payout event.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Architectural Footer */}
      <footer className="border-t border-border bg-slate-950 text-slate-100">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-4 py-12 md:grid-cols-4 md:px-6 lg:px-8">
          <div className="space-y-3 md:col-span-2">
            <EdnoLogo variant="horizontal" className="h-7 brightness-0 invert" />
            <p className="max-w-md text-sm leading-relaxed text-slate-300">
              India&apos;s dual-verified real estate discovery portal. Built for architectural
              transparency — all bookings are finalized offline at the builder&apos;s office with
              end-to-end verification.
            </p>
            <p className="font-mono text-xs text-gold">
              RERA-ALIGNED LISTINGS • ZERO DIRECT PORTAL PAYMENTS
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Platform Access
            </h3>
            <ul className="space-y-2">
              <li>
                <a href="#projects" className="text-slate-200 transition-colors hover:text-gold">
                  Browse Projects
                </a>
              </li>
              <li>
                <Link
                  href="/partner-register"
                  className="text-slate-200 transition-colors hover:text-gold"
                >
                  Channel Partner KYC
                </Link>
              </li>
              <li>
                <Link href="/login" className="text-gold transition-colors hover:underline">
                  Builder &amp; Partner Sign-In
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              National Advisory Desk
            </h3>
            <p className="text-slate-200">
              Jaipur HQ • Expanding Pan-India
            </p>
            <p className="text-gold">advisory@ednorealty.com</p>
          </div>
        </div>

        <div className="border-t border-slate-800">
          <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-slate-400 sm:flex-row md:px-6 lg:px-8">
            <p>© {new Date().getFullYear()} EDNO Realty Pvt. Ltd. All rights reserved.</p>
            <p>RERA Compliance • Privacy • Terms</p>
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
          openEnquiry(`${project.name} (${project.cityName})`, project.cityId);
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
