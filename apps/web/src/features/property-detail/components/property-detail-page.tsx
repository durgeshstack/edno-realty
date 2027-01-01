'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  Navigation,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EdnoLogo } from '@/components/common/edno-logo';
import { AmenitiesGrid } from '@/components/common/amenities-grid';
import { ErrorState } from '@/components/common/states';
import { fetchDiscoveryCities } from '@/features/discovery/api/discovery.api';
import { DiscoveryHeader } from '@/features/discovery/components/discovery-header';
import { FestivalPosterHost } from '@/features/festival-posters/festival-poster-host';
import {
  formatAreaRangeSqft,
  formatAvailabilityLabel,
  formatDisplayDate,
  formatPossessionStatus,
  formatPriceRangeInr,
  formatRelativeTime,
} from '@/features/discovery/utils/format';
import {
  buildUpcomingDateOptions,
  resendCustomerSiteVisitOtp,
  sendCustomerSiteVisitOtp,
  verifyCustomerSiteVisitOtp,
  type VerifySiteVisitResponseData,
} from '@/features/customer-enquiry/api/customer-enquiry.api';
import { OtpDigitInput } from '@/features/customer-enquiry/components/otp-digit-input';
import {
  captureReferralCodeFromUrl,
  getStoredReferralCode,
} from '@/features/customer-enquiry/utils/referral';
import { ApiClientError, resolveMediaUrl } from '@/lib/api-client';
import { cn, formatProjectName } from '@/lib/utils';
import {
  fetchProjectMap,
  fetchProjectMedia,
  fetchPropertyDetail,
  fetchSimilarProjects,
} from '../api/property-detail.api';
import type { ProjectMediaItem, PropertyDetailData } from '../types/property-detail.types';
import { buildProjectDetailHref } from '../utils/slug';
import { ProjectGallery } from './project-gallery';
import { ProjectVariantsSection } from './project-variants-section';

const ProjectFaqsSection = dynamic(
  () => import('@/features/project-faqs/project-faqs-section').then((mod) => mod.ProjectFaqsSection),
  { ssr: false },
);
const ProjectReviewsSection = dynamic(
  () => import('@/features/reviews/project-reviews-section').then((mod) => mod.ProjectReviewsSection),
  { ssr: false },
);
const EnquiryOtpModal = dynamic(
  () => import('@/features/customer-enquiry/components/enquiry-otp-modal').then((mod) => mod.EnquiryOtpModal),
  { ssr: false },
);
const ProjectMapPreview = dynamic(
  () => import('./project-map-preview').then((mod) => mod.ProjectMapPreview),
  { ssr: false },
);
const ShareProjectModal = dynamic(
  () => import('./share-project-modal').then((mod) => mod.ShareProjectModal),
  { ssr: false },
);

interface PropertyDetailPageProps {
  idOrSlug: string;
  initialData?: PropertyDetailData | null;
}

const TIME_SLOT_OPTIONS = [
  { value: '10:30', label: '10:30 AM' },
  { value: '12:30', label: '12:30 PM' },
  { value: '15:30', label: '03:30 PM' },
  { value: '17:00', label: '05:00 PM' },
] as const;

function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 md:px-6 lg:px-8">
      <div className="h-4 w-56 animate-pulse rounded bg-muted" />
      <div className="flex justify-between gap-4">
        <div className="space-y-3">
          <div className="h-6 w-48 animate-pulse rounded bg-muted" />
          <div className="h-10 w-80 animate-pulse rounded bg-muted" />
        </div>
        <div className="h-14 w-52 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-[420px] animate-pulse rounded-xl bg-muted lg:col-span-9" />
        <div className="hidden gap-4 lg:col-span-3 lg:grid">
          <div className="h-[130px] animate-pulse rounded-xl bg-muted" />
          <div className="h-[130px] animate-pulse rounded-xl bg-muted" />
          <div className="h-[130px] animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    </div>
  );
}

export function PropertyDetailPage({ idOrSlug, initialData }: PropertyDetailPageProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();

  const latParam = searchParams.get('lat');
  const lngParam = searchParams.get('lng');
  const originLat =
    latParam !== null && Number.isFinite(Number(latParam)) ? Number(latParam) : undefined;
  const originLng =
    lngParam !== null && Number.isFinite(Number(lngParam)) ? Number(lngParam) : undefined;

  const upcomingDates = React.useMemo(() => buildUpcomingDateOptions(4), []);

  // Capture partner referral code (?ref=CODE) into 30-day cookie on arrival
  React.useEffect(() => {
    captureReferralCodeFromUrl();
  }, []);

  // Modals
  const [shareOpen, setShareOpen] = React.useState(false);
  const [enquiryOpen, setEnquiryOpen] = React.useState(false);
  const [enquiryMode, setEnquiryMode] = React.useState<'enquiry' | 'site_visit'>('enquiry');
  const [activeDoc, setActiveDoc] = React.useState<ProjectMediaItem | null>(null);

  // Stitch Sticky Site Visit Scheduler State (real CP-03 OTP flow)
  const [visitMode, setVisitMode] = React.useState<'in_person' | 'live_video'>('in_person');
  const [visitDate, setVisitDate] = React.useState(upcomingDates[0]?.value ?? '');
  const [visitSlot, setVisitSlot] = React.useState<string>(TIME_SLOT_OPTIONS[0].value);
  const [visitorName, setVisitorName] = React.useState('');
  const [visitorPhone, setVisitorPhone] = React.useState('');
  const [visitorEmail, setVisitorEmail] = React.useState('');
  const [visitConsent, setVisitConsent] = React.useState(false);
  const [visitHoneypot, setVisitHoneypot] = React.useState('');
  const [visitStep, setVisitStep] = React.useState<'form' | 'otp' | 'confirmed'>('form');
  const [visitOtpToken, setVisitOtpToken] = React.useState('');
  const [visitOtpCode, setVisitOtpCode] = React.useState('');
  const [visitCooldown, setVisitCooldown] = React.useState(0);
  const [visitSubmitting, setVisitSubmitting] = React.useState(false);
  const [visitResending, setVisitResending] = React.useState(false);
  const [visitError, setVisitError] = React.useState<string | null>(null);
  const [visitResult, setVisitResult] = React.useState<VerifySiteVisitResponseData | null>(null);

  React.useEffect(() => {
    if (visitCooldown <= 0) return;
    const t = window.setInterval(() => setVisitCooldown((p) => Math.max(0, p - 1)), 1000);
    return () => window.clearInterval(t);
  }, [visitCooldown]);

  const citiesQuery = useQuery({
    queryKey: ['discovery', 'cities'],
    queryFn: fetchDiscoveryCities,
    staleTime: 5 * 60 * 1000,
  });

  const detailQuery = useQuery({
    queryKey: ['customer-project-detail', idOrSlug, originLat ?? null, originLng ?? null],
    queryFn: () => fetchPropertyDetail(idOrSlug, { lat: originLat, lng: originLng }),
    initialData:
      initialData && originLat === undefined && originLng === undefined
        ? initialData
        : undefined,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const projectId = detailQuery.data?.id ?? null;

  const mediaQuery = useQuery({
    queryKey: ['customer-project-media', projectId],
    queryFn: () => fetchProjectMedia(projectId as number),
    enabled: projectId !== null,
    staleTime: 4 * 60 * 1000,
  });

  const mapQuery = useQuery({
    queryKey: ['customer-project-map', projectId],
    queryFn: () => fetchProjectMap(projectId as number),
    enabled: projectId !== null,
    staleTime: 5 * 60 * 1000,
  });

  const similarQuery = useQuery({
    queryKey: ['customer-project-similar', projectId],
    queryFn: () => fetchSimilarProjects(projectId as number, 4),
    enabled: projectId !== null,
    staleTime: 5 * 60 * 1000,
  });

  const detail = detailQuery.data;
  const media = mediaQuery.data?.media ?? [];
  const documents = React.useMemo(
    () =>
      media.filter(
        (m) => m.media_type !== 'image' && m.media_type !== 'video' && m.media_type !== 'video_link',
      ),
    [media],
  );
  const videoLinks = React.useMemo(
    () => media.filter((m) => m.media_type === 'video_link'),
    [media],
  );

  const getYouTubeEmbedUrl = (rawUrl: string): string | null => {
    try {
      const u = new URL(rawUrl);
      if (u.hostname.includes('youtu.be')) {
        const vid = u.pathname.replace(/^\//, '').split('/')[0];
        return vid ? `https://www.youtube.com/embed/${vid}` : null;
      }
      if (u.hostname.includes('youtube.com')) {
        const vid = u.searchParams.get('v') || u.pathname.split('/embed/')[1]?.split('/')[0];
        return vid ? `https://www.youtube.com/embed/${vid}` : null;
      }
    } catch {
      return null;
    }
    return null;
  };
  const similarProjects = similarQuery.data?.projects ?? [];

  const openEnquiry = (actionLabel: 'Enquire Now' | 'Request Site Visit') => {
    if (!detail) return;
    setEnquiryMode(actionLabel === 'Request Site Visit' ? 'site_visit' : 'enquiry');
    setEnquiryOpen(true);
  };

  const handleSendVisitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setVisitError(null);

    const digits = visitorPhone.replace(/\D/g, '');
    const normalizedMobile =
      digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;

    if (visitorName.trim().length < 2) {
      setVisitError('Please enter your full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
      setVisitError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(visitorEmail.trim())) {
      setVisitError('Please enter a valid email address.');
      return;
    }
    if (!visitConsent) {
      setVisitError('Please accept the consent checkbox to proceed.');
      return;
    }

    setVisitSubmitting(true);
    try {
      const res = await sendCustomerSiteVisitOtp({
        name: visitorName.trim(),
        mobile: normalizedMobile,
        email: visitorEmail.trim().toLowerCase(),
        project_id: detail.id,
        preferred_date: visitDate,
        preferred_time: visitSlot,
        visit_mode: visitMode,
        consent_given: true,
        referral_code: getStoredReferralCode(),
        honeypot: visitHoneypot,
      });
      setVisitOtpToken(res.otp_token);
      setVisitOtpCode('');
      setVisitCooldown(60);
      setVisitStep('otp');
    } catch (err) {
      setVisitError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not send OTP right now. Please try again.',
      );
    } finally {
      setVisitSubmitting(false);
    }
  };

  const handleVerifyVisitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setVisitError(null);
    if (!/^\d{6}$/.test(visitOtpCode)) {
      setVisitError('Enter the 6-digit OTP sent to your email.');
      return;
    }
    setVisitSubmitting(true);
    try {
      const data = await verifyCustomerSiteVisitOtp({
        otp_token: visitOtpToken,
        otp: visitOtpCode,
      });
      queryClient.removeQueries({ queryKey: ['customer-account'] });
      setVisitResult(data);
      setVisitStep('confirmed');
    } catch (err) {
      setVisitError(
        err instanceof ApiClientError
          ? err.message
          : 'Verification failed. Please check the code.',
      );
    } finally {
      setVisitSubmitting(false);
    }
  };

  const handleResendVisitOtp = async () => {
    if (visitCooldown > 0 || !visitOtpToken) return;
    setVisitResending(true);
    setVisitError(null);
    try {
      await resendCustomerSiteVisitOtp(visitOtpToken);
      setVisitOtpCode('');
      setVisitCooldown(60);
    } catch (err) {
      setVisitError(
        err instanceof ApiClientError ? err.message : 'Unable to resend OTP right now.',
      );
    } finally {
      setVisitResending(false);
    }
  };

  const scrollToScheduler = () => {
    const el = document.getElementById('site-visit-scheduler');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-portal-surface text-foreground">
      <FestivalPosterHost />
      <DiscoveryHeader
        cities={citiesQuery.data ?? []}
        selectedCityId={detail?.city.id ?? null}
        onCityChange={(cityId) => {
          router.push(cityId ? `/?city_id=${cityId}` : '/');
        }}
        onQuickTypeSelect={(projectType) => {
          router.push(projectType ? `/?project_type=${projectType}` : '/');
        }}
        onOpenCallback={scrollToScheduler}
      />

      <main className="flex-1 pb-24 lg:pb-0">
        {detailQuery.isLoading && !detail ? (
          <DetailSkeleton />
        ) : detailQuery.isError || !detail ? (
          <div className="mx-auto max-w-xl px-4 py-20">
            <ErrorState
              title="Project not found"
              description="This project may be unpublished, removed, or the link may be incorrect."
            />
            <div className="mt-6 flex justify-center">
              <Button asChild>
                <Link href="/">
                  <ArrowLeft className="h-4 w-4" />
                  Back to Discovery
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-[1280px] flex-col gap-8 px-4 py-8 md:px-6 lg:px-8">
            {/* Breadcrumb & Verification Summary Header (Stitch layout) */}
            <section aria-label="Property Summary Header" className="flex flex-col gap-4">
              <nav
                aria-label="Breadcrumb"
                className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground"
              >
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>All Verified Projects</span>
                </Link>
                <span aria-hidden="true">/</span>
                <Link
                  href={`/?city_id=${detail.city.id}`}
                  className="transition-colors hover:text-foreground"
                >
                  {detail.city.name}
                </Link>
                <span aria-hidden="true">/</span>
                <span className="text-foreground">{formatProjectName(detail.name)}</span>
              </nav>

              <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end lg:gap-8">
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      role="status"
                      className="inline-flex items-center gap-1.5 rounded-sm bg-emerald-tint px-2.5 py-1 text-[11px] font-bold text-emerald-tint-foreground"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Dual-Verified
                    </span>
                    {detail.rera_number ? (
                      <span className="rounded-sm bg-gold-tint px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums text-gold-tint-foreground">
                        RERA: {detail.rera_number}
                      </span>
                    ) : null}
                    {detail.last_verified_at ? (
                      <span className="rounded-sm bg-portal-surface-low px-2.5 py-1 text-[11px] font-bold tabular-nums text-muted-foreground">
                        {formatRelativeTime(detail.last_verified_at)}
                      </span>
                    ) : null}
                    {detail.distance_km !== null ? (
                      <span className="inline-flex items-center gap-1 rounded-sm bg-primary px-2.5 py-1 text-[11px] font-semibold tabular-nums text-primary-foreground">
                        <Navigation className="h-3 w-3" />
                        {detail.distance_km.toFixed(1)} km away
                      </span>
                    ) : null}
                  </div>

                  <h1 className="text-3xl font-bold leading-tight tracking-tight text-foreground md:text-[40px]">
                    {formatProjectName(detail.name)}
                  </h1>
                  <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground md:text-base">
                    By <span className="font-bold text-foreground">{detail.builder.name}</span>
                    {detail.builder.type ? (
                      <span className="capitalize"> ({detail.builder.type})</span>
                    ) : null}
                    {' • '}
                    {detail.location ? `${detail.location}, ${detail.city.name}` : detail.city.name}
                    {detail.unit_types_available.length > 0
                      ? ` • ${detail.unit_types_available.join(', ')}`
                      : ''}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col gap-1.5 lg:items-end lg:text-right">
                  <span className="whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Verified Price Range
                  </span>
                  <p className="whitespace-nowrap text-2xl font-bold leading-none tracking-tight tabular-nums text-foreground sm:text-3xl md:text-[34px]">
                    {formatPriceRangeInr(detail.price_range.min, detail.price_range.max)}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-0.5 lg:flex-nowrap lg:justify-end">
                    <span className="whitespace-nowrap text-xs font-medium text-muted-foreground">
                      {formatAvailabilityLabel(detail.available_units_count)} • Zero Portal Fees
                    </span>
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-bold text-gold-bronze hover:underline"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Stitch 9/3 Architectural Media Gallery */}
            <section aria-label="Property Gallery">
              <ProjectGallery
                projectName={formatProjectName(detail.name)}
                media={media}
                onOpenDocument={(doc) => setActiveDoc(doc)}
              />
            </section>

            {/* Main 8/4 Split */}
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              {/* Left Content Column (8 cols) */}
              <div className="min-w-0 flex flex-col gap-8 lg:col-span-8">
                {/* Key Specifications Strip */}
                <section
                  aria-label="Key Specifications"
                  className="grid grid-cols-2 gap-5 rounded-xl border border-border bg-card p-6 shadow-card-inner sm:grid-cols-4"
                >
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Project Type
                    </span>
                    <span className="text-base font-bold capitalize text-foreground">
                      {detail.project_type}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Configurations
                    </span>
                    <span className="text-base font-bold text-foreground">
                      {detail.unit_types_available.length > 0
                        ? detail.unit_types_available.slice(0, 3).join(', ')
                        : 'On Request'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Super Built-up Area
                    </span>
                    <span className="text-base font-bold tabular-nums text-foreground">
                      {formatAreaRangeSqft(detail.area_range?.min, detail.area_range?.max)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Availability
                    </span>
                    <span className="text-base font-bold text-emerald-verified">
                      {formatAvailabilityLabel(detail.available_units_count)}
                    </span>
                  </div>
                  {formatPossessionStatus(detail.possession_date) ? (
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Possession
                      </span>
                      <span className="text-base font-bold text-foreground">
                        {formatPossessionStatus(detail.possession_date)}
                      </span>
                    </div>
                  ) : null}
                  {formatDisplayDate(detail.launch_date) ? (
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Launch Date
                      </span>
                      <span className="text-base font-bold text-foreground">
                        {formatDisplayDate(detail.launch_date)}
                      </span>
                    </div>
                  ) : null}
                  {detail.total_towers ? (
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Total Towers
                      </span>
                      <span className="text-base font-bold tabular-nums text-foreground">
                        {detail.total_towers}
                      </span>
                    </div>
                  ) : null}
                </section>

                {/* About & Amenities Card */}
                {detail.description ||
                detail.amenities.length > 0 ||
                (detail.key_highlights && detail.key_highlights.length > 0) ||
                detail.parking ||
                detail.total_floors ? (
                  <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-card-inner">
                    {detail.description ? (
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                          Overview
                        </span>
                        <h2 className="text-2xl font-bold tracking-tight text-foreground">
                          About This Project
                        </h2>
                        <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                          {detail.description}
                        </p>
                      </div>
                    ) : null}

                    {detail.key_highlights && detail.key_highlights.length > 0 ? (
                      <div
                        className={cn(
                          'space-y-3',
                          detail.description && 'border-t border-border pt-5',
                        )}
                      >
                        <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                          Key Highlights
                        </h3>
                        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {detail.key_highlights.map((point, idx) => (
                            <li
                              key={`${point}-${idx}`}
                              className="flex items-start gap-2 rounded-lg border border-border bg-portal-surface-low px-3 py-2 text-sm text-foreground"
                            >
                              <span
                                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold"
                                aria-hidden="true"
                              />
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {detail.amenities.length > 0 || detail.parking || detail.total_floors ? (
                      <div
                        className={cn(
                          'space-y-4',
                          (detail.description ||
                            (detail.key_highlights && detail.key_highlights.length > 0)) &&
                            'border-t border-border pt-5',
                        )}
                      >
                        <AmenitiesGrid
                          amenities={detail.amenities}
                          projectName={formatProjectName(detail.name)}
                        />
                        {detail.parking || detail.total_floors ? (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {detail.parking ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-portal-surface-low px-3 py-1.5 text-xs font-medium text-foreground">
                                <Car className="h-3.5 w-3.5 text-gold" />
                                {detail.parking}
                              </span>
                            ) : null}
                            {detail.total_floors ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-portal-surface-low px-3 py-1.5 text-xs font-medium text-foreground">
                                <Layers className="h-3.5 w-3.5 text-gold" />
                                {detail.total_floors} Floors
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </section>
                ) : null}

                {/* Available Units & Verified Pricing Card */}
                <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-card-inner">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                        Transparent Cost Sheet
                      </span>
                      <h2 className="text-2xl font-bold tracking-tight text-foreground">
                        Available Configurations
                      </h2>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Verified available inventory only
                    </span>
                  </div>

                  <ProjectVariantsSection
                    projectId={detail.id}
                    projectName={detail.name}
                    possessionLabel={formatPossessionStatus(detail.possession_date)}
                    onEnquire={() => openEnquiry('Enquire Now')}
                  />

                  <div className="flex items-start gap-2.5 rounded-lg border border-border bg-portal-surface-low px-4 py-3">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Direct bookings are finalized at the builder&apos;s office with our
                      team&apos;s end-to-end verification. Zero online booking payments are
                      collected on EDNO Realty.
                    </p>
                  </div>
                </section>

                {/* Floor Plans & Documents Card */}
                {documents.length > 0 ? (
                  <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-card-inner">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                        Architectural Blueprints
                      </span>
                      <h2 className="text-2xl font-bold tracking-tight text-foreground">
                        Floor Plans, Stilt Plan, Club House &amp; Brochures
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-portal-surface-low/60 p-3.5 transition-colors hover:border-gold"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gold-tint/70 text-gold-bronze">
                              <FileText className="h-5 w-5" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold text-foreground">
                                {doc.label || doc.file_name || doc.media_type.replace(/_/g, ' ')}
                              </p>
                              <p className="text-xs capitalize text-muted-foreground">
                                {doc.media_type.replace(/_/g, ' ')}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 rounded-lg bg-card px-2.5 text-xs"
                              onClick={() => setActiveDoc(doc)}
                            >
                              View
                            </Button>
                            <Button
                              asChild
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-lg"
                            >
                              <a
                                href={resolveMediaUrl(doc.signed_url || doc.url)}
                                download={doc.file_name || undefined}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Download document"
                              >
                                <Download className="h-4 w-4" />
                              </a>
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}

                {/* Project Video Links */}
                {videoLinks.length > 0 ? (
                  <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-card-inner">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                        Walkthrough &amp; Showcase
                      </span>
                      <h2 className="text-2xl font-bold tracking-tight text-foreground">
                        Project Video
                      </h2>
                    </div>
                    <div className="space-y-4">
                      {videoLinks.map((vl) => {
                        const embedUrl = getYouTubeEmbedUrl(vl.url);
                        return (
                          <div key={vl.id} className="space-y-2 rounded-xl border border-border bg-portal-surface-low/50 p-3">
                            {embedUrl ? (
                              <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
                                <iframe
                                  src={embedUrl}
                                  title={vl.label || vl.file_name || 'Project video'}
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                  className="h-full w-full"
                                />
                              </div>
                            ) : null}
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-semibold text-foreground">
                                {vl.label || vl.file_name || 'Project Video Link'}
                              </span>
                              <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                                <a href={vl.url} target="_blank" rel="noopener noreferrer">
                                  Watch Video <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : null}

                {/* Location & Map Preview Card */}
                <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-card-inner">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Neighborhood &amp; Connectivity
                    </span>
                    <h2 className="text-2xl font-bold tracking-tight text-foreground">Location</h2>
                  </div>
                  <ProjectMapPreview
                    projectName={formatProjectName(detail.name)}
                    location={detail.location}
                    cityName={detail.city.name}
                    mapData={mapQuery.data ?? null}
                  />
                </section>

                {/* About Builder Card (Public info only — contact hidden) */}
                <section className="flex flex-col gap-2 rounded-xl border border-border bg-card p-6 shadow-card-inner">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                    Developer Credentials
                  </span>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xl font-bold text-foreground">{detail.builder.name}</h2>
                    {detail.builder.type ? (
                      <span className="rounded-full bg-gold-tint px-2.5 py-0.5 text-[11px] font-semibold capitalize text-gold-tint-foreground">
                        {detail.builder.type} Developer
                      </span>
                    ) : null}
                  </div>
                  {detail.rera_number ? (
                    <p className="font-mono text-xs tabular-nums text-muted-foreground">
                      RERA: {detail.rera_number}
                    </p>
                  ) : null}
                  <p className="pt-1 text-xs text-muted-foreground">
                    All enquiries, brochures, and guided site visits are coordinated through EDNO
                    Realty&apos;s verified advisory team.
                  </p>
                </section>
              </div>

              {/* Right Column: Stitch Sticky Site Visit Scheduler (4 cols) */}
              <aside
                id="site-visit-scheduler"
                aria-label="Schedule Site Visit"
                className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-card lg:sticky lg:top-24 lg:col-span-4"
              >
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-verified">
                    Dedicated Specialist
                  </span>
                  <h2 className="text-2xl font-bold tracking-tight text-foreground">
                    Schedule Site Visit
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Guided tour of {formatProjectName(detail.name)} with our {detail.city.name} verification desk.
                  </p>
                </div>

                {visitStep === 'confirmed' && visitResult ? (
                  <div className="flex flex-col gap-2.5 rounded-xl bg-emerald-tint p-4 text-emerald-tint-foreground">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-5 w-5 shrink-0" />
                      <span className="text-sm font-bold">Site Visit Requested!</span>
                    </div>
                    <p className="text-xs leading-relaxed">
                      Preferred:{' '}
                      <span className="font-bold tabular-nums">
                        {visitResult.preferred_visit.formatted}
                      </span>
                      <br />
                      Lead Ref:{' '}
                      <span className="font-mono font-bold">{visitResult.lead_code}</span>
                      {' · '}
                      Visit ID:{' '}
                      <span className="font-mono font-bold">{visitResult.site_visit_code}</span>
                    </p>
                    <div className="flex flex-wrap gap-3 pt-1">
                      <Link
                        href="/account/enquiries"
                        className="text-xs font-bold underline"
                      >
                        View My Site Visits →
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setVisitResult(null);
                          setVisitStep('form');
                          setVisitOtpCode('');
                        }}
                        className="text-xs font-semibold opacity-80 hover:underline"
                      >
                        Schedule Another
                      </button>
                    </div>
                  </div>
                ) : visitStep === 'otp' ? (
                  <form onSubmit={(e) => void handleVerifyVisitOtp(e)} className="flex flex-col gap-4">
                    <p className="text-xs text-muted-foreground">
                      Enter the 6-digit OTP sent to{' '}
                      <span className="font-semibold text-foreground">{visitorEmail}</span>
                    </p>
                    <OtpDigitInput
                      value={visitOtpCode}
                      onChange={(val) => {
                        setVisitOtpCode(val);
                        if (visitError) setVisitError(null);
                      }}
                      disabled={visitSubmitting}
                      hasError={Boolean(visitError)}
                    />
                    {visitError ? (
                      <p className="text-xs font-medium text-destructive">{visitError}</p>
                    ) : null}
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => {
                          setVisitStep('form');
                          setVisitError(null);
                        }}
                        className="font-semibold hover:text-foreground"
                      >
                        ← Back
                      </button>
                      {visitCooldown > 0 ? (
                        <span className="tabular-nums">Resend in {visitCooldown}s</span>
                      ) : (
                        <button
                          type="button"
                          disabled={visitResending}
                          onClick={() => void handleResendVisitOtp()}
                          className="font-bold text-gold-bronze hover:underline"
                        >
                          {visitResending ? 'Sending...' : 'Resend OTP'}
                        </button>
                      )}
                    </div>
                    <Button
                      type="submit"
                      size="lg"
                      disabled={visitSubmitting || visitOtpCode.length < 6}
                      className="w-full"
                    >
                      {visitSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Calendar className="h-4 w-4" />
                      )}
                      Verify &amp; Confirm Visit
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handleSendVisitOtp(e)} className="flex flex-col gap-3.5">
                    <div className="hidden" aria-hidden="true">
                      <input
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={visitHoneypot}
                        onChange={(e) => setVisitHoneypot(e.target.value)}
                      />
                    </div>

                    {/* Visit Mode Toggle */}
                    <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-portal-surface-low p-1">
                      {(
                        [
                          { id: 'in_person', label: 'In-Person Tour' },
                          { id: 'live_video', label: 'Live Video Tour' },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setVisitMode(mode.id)}
                          className={cn(
                            'rounded-md px-2 py-2 text-xs font-bold transition-colors',
                            visitMode === mode.id
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>

                    {/* Date Selector Pills */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Select Date
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {upcomingDates.map((d) => (
                          <button
                            key={d.value}
                            type="button"
                            onClick={() => setVisitDate(d.value)}
                            className={cn(
                              'rounded-lg border px-3 py-2 text-left text-xs font-bold tabular-nums transition-colors',
                              visitDate === d.value
                                ? 'border-gold bg-gold-tint/50 text-foreground'
                                : 'border-border bg-portal-surface text-muted-foreground hover:border-gold',
                            )}
                          >
                            {d.short}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Time Slot Pills */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Preferred Slot
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {TIME_SLOT_OPTIONS.map((slot) => (
                          <button
                            key={slot.value}
                            type="button"
                            onClick={() => setVisitSlot(slot.value)}
                            className={cn(
                              'rounded-lg border px-3 py-2 text-center text-xs font-bold tabular-nums transition-colors',
                              visitSlot === slot.value
                                ? 'border-gold bg-gold-tint/50 text-foreground'
                                : 'border-border bg-portal-surface text-muted-foreground hover:border-gold',
                            )}
                          >
                            {slot.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label
                        htmlFor="dv-name"
                        className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                      >
                        Full Name
                      </Label>
                      <Input
                        id="dv-name"
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                        placeholder="Ananya Malhotra"
                        required
                        className="bg-portal-surface focus-visible:ring-gold"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label
                        htmlFor="dv-mobile"
                        className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                      >
                        Mobile Number
                      </Label>
                      <Input
                        id="dv-mobile"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        pattern="[6-9][0-9]{9}"
                        value={visitorPhone}
                        onChange={(e) => setVisitorPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="9829044510"
                        required
                        className="bg-portal-surface tabular-nums focus-visible:ring-gold"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label
                        htmlFor="dv-email"
                        className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                      >
                        Email Address (OTP Verified)
                      </Label>
                      <Input
                        id="dv-email"
                        type="email"
                        value={visitorEmail}
                        onChange={(e) => setVisitorEmail(e.target.value)}
                        placeholder="ananya@domain.in"
                        required
                        className="bg-portal-surface focus-visible:ring-gold"
                      />
                    </div>

                    <div className="flex items-start gap-2">
                      <Checkbox
                        id="dv-consent"
                        checked={visitConsent}
                        onCheckedChange={(checked) => setVisitConsent(Boolean(checked))}
                        className="mt-0.5"
                      />
                      <Label
                        htmlFor="dv-consent"
                        className="cursor-pointer text-[11px] font-normal leading-snug text-muted-foreground"
                      >
                        I consent to being contacted by Edno Realty regarding this site visit
                        request.
                      </Label>
                    </div>

                    {visitError ? (
                      <p className="text-xs font-medium text-destructive">{visitError}</p>
                    ) : null}

                    <Button
                      type="submit"
                      size="lg"
                      disabled={visitSubmitting}
                      className="w-full"
                    >
                      {visitSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Calendar className="h-4 w-4" />
                      )}
                      Send OTP &amp; Confirm Visit
                    </Button>
                  </form>
                )}

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => openEnquiry('Enquire Now')}
                  >
                    Enquire Now
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShareOpen(true)}
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share
                  </Button>
                </div>

                <p className="border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
                  Zero online payment required. Final allotment is completed at the{' '}
                  {detail.builder.name} office.
                </p>
              </aside>
            </div>

            {/* Verified Ratings & Reviews */}
            <ProjectReviewsSection
              projectId={detail.id}
              projectName={detail.name}
              builderId={detail.builder.id}
              builderName={detail.builder.name}
            />

            {/* Project Buyer Q&A / FAQs */}
            <ProjectFaqsSection projectId={detail.id} projectName={detail.name} />

            {/* Related Verified Properties (Stitch card parity) */}
            {similarProjects.length > 0 ? (
              <section
                aria-label="Related Verified Properties"
                className="flex flex-col gap-6 border-t border-border pt-10"
              >
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
                      Similar Verified Inventory
                    </span>
                    <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                      Related Verified Properties
                    </h2>
                  </div>
                  <Link
                    href={`/?city_id=${detail.city.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground transition-colors hover:text-gold-bronze"
                  >
                    <span>View All in {detail.city.name}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {similarProjects.map((sp) => (
                    <article
                      key={sp.id}
                      className="group relative flex h-full flex-col justify-between overflow-hidden rounded-xl border border-border bg-card shadow-card transition-all duration-300 ease-out will-change-transform hover:z-20 hover:-translate-y-1.5 hover:scale-[1.03] hover:border-gold hover:shadow-2xl"
                    >
                      <div>
                        <Link
                          href={buildProjectDetailHref(sp.id, sp.name)}
                          className="relative block h-44 overflow-hidden bg-portal-surface-low"
                        >
                          {sp.cover_image_url ? (
                            <img
                              src={resolveMediaUrl(sp.cover_image_url)}
                              alt={formatProjectName(sp.name)}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                              <Building2 className="h-8 w-8 text-gold/60" />
                            </div>
                          )}
                          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-sm bg-emerald-tint px-2 py-0.5 text-[11px] font-bold text-emerald-tint-foreground">
                            <ShieldCheck className="h-3 w-3" />
                            Verified
                          </span>
                          {sp.distance_km !== null ? (
                            <span className="absolute right-3 bottom-3 rounded-sm bg-slate-950/85 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">
                              {sp.distance_km.toFixed(1)} km away
                            </span>
                          ) : null}
                        </Link>
                        <div className="space-y-1.5 p-4">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="truncate font-semibold uppercase">
                              {sp.builder_name}
                            </span>
                            <span className="shrink-0 capitalize">{sp.project_type}</span>
                          </div>
                          <Link href={buildProjectDetailHref(sp.id, sp.name)}>
                            <h3 className="truncate text-lg font-bold text-foreground transition-colors group-hover:text-gold-bronze">
                              {formatProjectName(sp.name)}
                            </h3>
                          </Link>
                          <p className="truncate text-xs text-muted-foreground">
                            {sp.location || sp.city_name}
                          </p>
                          <div className="flex items-baseline justify-between pt-2">
                            <span className="text-[11px] font-bold uppercase text-muted-foreground">
                              Starting
                            </span>
                            <span className="text-base font-bold tabular-nums text-foreground">
                              {formatPriceRangeInr(sp.price_range.min, sp.price_range.max)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <footer className="flex items-center justify-between border-t border-border bg-portal-surface-low px-4 py-3 text-xs font-bold">
                        <Link
                          href={buildProjectDetailHref(sp.id, sp.name)}
                          className="text-foreground transition-colors hover:text-gold-bronze"
                        >
                          View Details
                        </Link>
                        <Link
                          href={`${buildProjectDetailHref(sp.id, sp.name)}#site-visit-scheduler`}
                          className="text-emerald-verified hover:underline"
                        >
                          Book Site Visit
                        </Link>
                      </footer>
                    </article>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </main>

      {/* Mobile Bottom Sticky CTA Bar */}
      {detail ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tabular-nums text-foreground">
                {formatPriceRangeInr(detail.price_range.min, detail.price_range.max)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {formatAvailabilityLabel(detail.available_units_count)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={scrollToScheduler}>
                Site Visit
              </Button>
              <Button type="button" size="sm" onClick={() => openEnquiry('Enquire Now')}>
                Enquire Now
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Architectural Footer matching Stitch */}
      <footer className="mt-12 hidden border-t border-border bg-slate-950 text-slate-100 lg:block">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-6 py-12 md:grid-cols-4 lg:px-8">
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
          <div className="space-y-2 text-sm">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Platform Access
            </h3>
            <ul className="space-y-2">
              <li>
                <Link href="/" className="text-slate-200 hover:text-gold">
                  All Verified Projects
                </Link>
              </li>
              <li>
                <Link href="/partner-register" className="text-slate-200 hover:text-gold">
                  Channel Partner KYC
                </Link>
              </li>
              <li>
                <Link href="/login" className="text-gold hover:underline">
                  Builder &amp; Partner Sign-In
                </Link>
              </li>
            </ul>
          </div>
          <div className="space-y-2 text-sm">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              National Advisory Desk
            </h3>
            <p className="text-slate-200">Jaipur HQ • Expanding Pan-India</p>
            <p className="text-gold">advisory@ednorealty.com</p>
          </div>
        </div>
        <div className="border-t border-slate-800">
          <div className="mx-auto flex max-w-[1280px] items-center justify-between px-6 py-4 text-xs text-slate-400 lg:px-8">
            <p>© {new Date().getFullYear()} EDNO Realty Pvt. Ltd. All rights reserved.</p>
            <p>RERA Compliance • Privacy • Terms</p>
          </div>
        </div>
      </footer>

      {/* Share Modal */}
      {detail ? (
        <ShareProjectModal
          open={shareOpen}
          onOpenChange={setShareOpen}
          projectName={formatProjectName(detail.name)}
          shareUrl={detail.share_url}
        />
      ) : null}

      {/* CP-03 OTP Enquiry / Site Visit Modal */}
      {detail ? (
        <EnquiryOtpModal
          open={enquiryOpen}
          onOpenChange={setEnquiryOpen}
          mode={enquiryMode}
          projectId={detail.id}
          projectName={formatProjectName(detail.name)}
        />
      ) : null}

      {/* Embedded Document / PDF Viewer Modal */}
      <Dialog open={Boolean(activeDoc)} onOpenChange={(o) => !o && setActiveDoc(null)}>
        <DialogContent className="max-h-[92vh] max-w-4xl rounded-2xl p-4 sm:p-6">
          <DialogHeader className="pr-8">
            <DialogTitle className="truncate">
              {activeDoc?.label || activeDoc?.file_name || 'Project Document'}
            </DialogTitle>
          </DialogHeader>
          {activeDoc ? (
            (() => {
              const docUrl = resolveMediaUrl(activeDoc.signed_url || activeDoc.url);
              const nameOrUrl = activeDoc.file_name || activeDoc.url || '';
              const isImage = /\.(jpe?g|png|webp|gif)$/i.test(nameOrUrl);
              const isOffice = /\.(pptx?|xlsx?|docx?|csv)(\?|#|$)/i.test(nameOrUrl);
              const isPdf =
                /\.pdf(\?|#|$)/i.test(nameOrUrl) ||
                (!isOffice &&
                  (activeDoc.media_type === 'brochure' ||
                    activeDoc.media_type === 'floor_plan'));
              const isPublicHttps = /^https:\/\//i.test(docUrl);
              const officeEmbedUrl =
                isOffice && isPublicHttps
                  ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(docUrl)}`
                  : null;

              return (
                <div className="space-y-3">
                  <div className="flex h-[65vh] items-center justify-center overflow-hidden rounded-xl border border-border bg-portal-surface-low">
                    {isImage ? (
                      <img
                        src={docUrl}
                        alt={activeDoc.label || activeDoc.file_name || 'Project media'}
                        className="h-full w-full object-contain"
                      />
                    ) : isPdf ? (
                      <iframe
                        src={docUrl}
                        title={activeDoc.label || 'PDF preview'}
                        className="h-full w-full bg-white"
                      />
                    ) : officeEmbedUrl ? (
                      <iframe
                        src={officeEmbedUrl}
                        title={activeDoc.label || 'Document preview'}
                        className="h-full w-full bg-white"
                      />
                    ) : isOffice ? (
                      <div className="flex max-w-sm flex-col items-center gap-3 px-6 text-center">
                        <FileText className="h-12 w-12 text-gold" />
                        <p className="text-sm font-semibold text-foreground">
                          {activeDoc.file_name || activeDoc.label || 'Office Document'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Browser cannot preview local PPT/Excel/Word files inline. Click{' '}
                          <strong>Download</strong> below to open it in Microsoft Office or LibreOffice.
                        </p>
                      </div>
                    ) : (
                      <iframe
                        src={docUrl}
                        title={activeDoc.label || 'Document preview'}
                        className="h-full w-full bg-white"
                      />
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button asChild variant="outline" size="sm">
                      <a
                        href={docUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open in New Tab
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                    <Button asChild size="sm">
                      <a
                        href={docUrl}
                        download={activeDoc.file_name || undefined}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </a>
                    </Button>
                  </div>
                </div>
              );
            })()
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
