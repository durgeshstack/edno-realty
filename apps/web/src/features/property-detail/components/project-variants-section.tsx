'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  PhoneCall,
  Video,
} from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { apiClient, resolveMediaUrl } from '@/lib/api-client';
import { cn, formatProjectName } from '@/lib/utils';
import {
  formatAreaRangeSqft,
  formatAvailabilityLabel,
} from '@/features/discovery/utils/format';
import type { ProjectConfigurationItem } from '@/features/builder-projects/components/project-configurations-tab';

function fmtPrice(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '';
  if (v >= 10000000) return `₹${(v / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
  if (v >= 100000) return `₹${(v / 100000).toFixed(2).replace(/\.00$/, '')} L`;
  return `₹${v.toLocaleString('en-IN')}`;
}

export function ProjectVariantsSection({
  projectId,
  projectName,
  possessionLabel,
  onEnquire,
}: {
  projectId: number;
  projectName?: string;
  possessionLabel?: string | null;
  onEnquire: () => void;
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [activeType, setActiveType] = React.useState<string>('all');

  const configsQuery = useQuery({
    queryKey: ['project-configurations', projectId],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<ProjectConfigurationItem[]>>(
          `/project-configurations/projects/${projectId}`,
        )
      ).data,
  });

  const variants = React.useMemo(
    () => configsQuery.data ?? [],
    [configsQuery.data],
  );

  const unitTypes = React.useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const v of variants) {
      const t = (v.unit_type || '').trim();
      if (t && !seen.has(t.toLowerCase())) {
        seen.add(t.toLowerCase());
        list.push(t);
      }
    }
    return list;
  }, [variants]);

  const filtered = React.useMemo(() => {
    if (activeType === 'all') return variants;
    return variants.filter(
      (v) => (v.unit_type || '').trim().toLowerCase() === activeType.toLowerCase(),
    );
  }, [activeType, variants]);

  const superAreaRange = React.useMemo(() => {
    const values = filtered
      .map((v) => v.super_builtup_area_sqft ?? v.area_max_sqft ?? v.area_min_sqft)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0);
    if (values.length === 0) return null;
    return formatAreaRangeSqft(Math.min(...values), Math.max(...values));
  }, [filtered]);

  if (configsQuery.isLoading || variants.length === 0) return null;

  const scrollByCards = (dir: -1 | 1) => {
    scrollRef.current?.scrollBy({ left: dir * 380, behavior: 'smooth' });
  };

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-card-inner md:p-6">
      {/* Heading */}
      <div className="space-y-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
          Available Configurations
        </span>
        <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
          {projectName
            ? `${formatProjectName(projectName)} Floor Plans & Pricing`
            : 'Floor Plans & Pricing'}
        </h2>
      </div>

      {/* Filter Pills + Carousel Arrows */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveType('all')}
            className={cn(
              'rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors',
              activeType === 'all'
                ? 'border-gold bg-gold-tint text-gold-tint-foreground'
                : 'border-border bg-surface-low text-muted-foreground hover:border-gold/50 hover:text-foreground',
            )}
          >
            All
          </button>
          {unitTypes.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setActiveType(type)}
              className={cn(
                'rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors',
                activeType === type
                  ? 'border-gold bg-gold-tint text-gold-tint-foreground'
                  : 'border-border bg-surface-low text-muted-foreground hover:border-gold/50 hover:text-foreground',
              )}
            >
              {type}
            </button>
          ))}
        </div>

        {filtered.length > 2 ? (
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              aria-label="Scroll floor plans left"
              onClick={() => scrollByCards(-1)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-low text-foreground transition-colors hover:border-gold hover:text-gold-bronze"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Scroll floor plans right"
              onClick={() => scrollByCards(1)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-low text-foreground transition-colors hover:border-gold hover:text-gold-bronze"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>

      {/* Summary line */}
      <p className="text-xs font-medium text-muted-foreground tabular-nums">
        <strong className="text-foreground">
          {filtered.length} {filtered.length === 1 ? 'Size' : 'Sizes'}
        </strong>
        {superAreaRange ? (
          <>
            {'  |  '}Super Area:{' '}
            <strong className="text-foreground">{superAreaRange}</strong>
          </>
        ) : null}
      </p>

      {/* Horizontal Scrollable Variant Cards */}
      <div
        ref={scrollRef}
        className="flex gap-4 overflow-x-auto pb-2 [scrollbar-width:thin]"
      >
        {filtered.map((v) => {
          const displayPrice = v.total_price ?? v.price_min ?? v.price_max;
          const priceLabel =
            v.total_price !== null
              ? fmtPrice(v.total_price)
              : v.price_min !== null && v.price_max !== null
                ? `${fmtPrice(v.price_min)} – ${fmtPrice(v.price_max)}`
                : displayPrice !== null
                  ? fmtPrice(displayPrice)
                  : 'Price on request';

          const superBuiltup =
            v.super_builtup_area_sqft ?? v.area_max_sqft ?? v.area_min_sqft;
          const carpet = v.carpet_area_sqft ?? v.area_min_sqft;
          const primaryArea = carpet ?? superBuiltup;
          const primaryAreaLabel =
            carpet !== null ? 'Carpet Area' : 'Super Built-up Area';

          const docUrl = v.reference_doc_url ? resolveMediaUrl(v.reference_doc_url) : null;
          const isImageDoc = docUrl ? /\.(jpe?g|png|webp)(\?|#|$)/i.test(docUrl) : false;

          return (
            <article
              key={v.id}
              className="flex w-[310px] shrink-0 flex-col justify-between gap-4 rounded-xl border border-border bg-portal-surface-low/60 p-4 shadow-sm transition-all duration-200 hover:border-gold sm:w-[360px]"
            >
              {/* Top: Thumbnail + Core Spec */}
              <div className="flex items-start gap-3.5">
                <div className="relative flex h-24 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-card">
                  {isImageDoc && docUrl ? (
                    <img
                      src={docUrl}
                      alt={v.variant_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-muted-foreground">
                      <FileText className="h-7 w-7 text-gold/80" />
                      <span className="text-[10px] font-medium">Floor Plan</span>
                    </div>
                  )}
                  {docUrl ? (
                    <a
                      href={docUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="absolute inset-x-0 bottom-0 bg-primary/90 py-1 text-center text-[10px] font-semibold text-primary-foreground transition-opacity hover:opacity-100"
                    >
                      View Floor Plan
                    </a>
                  ) : null}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {primaryAreaLabel}
                  </p>
                  <h3 className="truncate text-sm font-bold text-foreground tabular-nums">
                    {primaryArea ? `${Math.round(primaryArea).toLocaleString('en-IN')} sqft` : v.variant_name}
                    {v.unit_type ? (
                      <span className="font-semibold text-muted-foreground">
                        {' '}
                        | {v.unit_type}
                      </span>
                    ) : null}
                  </h3>
                  <p className="text-base font-extrabold tabular-nums text-gold-bronze">
                    {priceLabel}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {possessionLabel ? `${possessionLabel} · ` : ''}
                    <span className="font-medium text-foreground">
                      {formatAvailabilityLabel(v.available_units)}
                    </span>
                  </p>
                </div>
              </div>

              {/* Footer: Video link + Contact CTA */}
              <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                <div className="flex items-center gap-3 text-xs">
                  {v.video_link ? (
                    <a
                      href={v.video_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-gold-bronze hover:underline"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Watch Video
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ) : (
                    <span className="truncate font-medium text-muted-foreground">
                      {v.variant_name}
                    </span>
                  )}
                </div>

                <Button
                  size="sm"
                  className="h-8 shrink-0 rounded-full px-4 text-xs font-semibold"
                  onClick={onEnquire}
                >
                  <PhoneCall className="h-3 w-3" />
                  Contact
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
