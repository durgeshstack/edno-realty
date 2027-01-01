'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  Building2,
  Crown,
  Flame,
  MapPin,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import {
  formatAvailabilityLabel,
  formatPossessionStatus,
  formatPriceRangeInr,
} from '@/features/discovery/utils/format';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn, formatProjectName } from '@/lib/utils';
import { RevealOnScroll } from '@/components/common/reveal-on-scroll';
import {
  fetchPublicCuratedCollections,
  type PublicCuratedCollection,
} from './curated-collections.api';

const SLUG_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'edno-select': Star,
  spotlight: Sparkles,
  'high-demand': Flame,
  'edno-originals': Crown,
  'prime-verdict': Award,
  'first-look': Zap,
};

const SLUG_GRADIENTS: Record<string, string> = {
  'edno-select': 'from-amber-500/15 via-surface-low to-muted',
  spotlight: 'from-blue-500/15 via-surface-low to-muted',
  'high-demand': 'from-rose-500/15 via-surface-low to-muted',
  'edno-originals': 'from-violet-500/15 via-surface-low to-muted',
  'prime-verdict': 'from-emerald-500/15 via-surface-low to-muted',
  'first-look': 'from-cyan-500/15 via-surface-low to-muted',
};

interface CuratedCollectionsSectionProps {
  cityId: number | null;
  cityName?: string | null;
  onViewProject: (projectId: number) => void;
}

export function CuratedCollectionsSection({
  cityId,
  cityName,
  onViewProject,
}: CuratedCollectionsSectionProps): React.JSX.Element | null {
  const query = useQuery({
    queryKey: ['public-curated-collections', cityId ?? 'all'],
    queryFn: () => fetchPublicCuratedCollections(cityId),
    staleTime: 2 * 60 * 1000,
  });

  const collections = React.useMemo<PublicCuratedCollection[]>(
    () => (query.data ?? []).filter((c) => c.projects.length > 0),
    [query.data],
  );

  const [activeSlug, setActiveSlug] = React.useState<string>('');
  const [expanded, setExpanded] = React.useState(false);

  React.useEffect(() => {
    if (collections.length === 0) return;
    if (!collections.some((c) => c.slug === activeSlug)) {
      setActiveSlug(collections[0]!.slug);
    }
  }, [activeSlug, collections]);

  if (query.isLoading || collections.length === 0) return null;

  const activeCollection =
    collections.find((c) => c.slug === activeSlug) ?? collections[0]!;
  const ActiveIcon = SLUG_ICONS[activeCollection.slug] ?? Star;
  const fallbackGradient =
    SLUG_GRADIENTS[activeCollection.slug] ?? 'from-gold/15 via-surface-low to-muted';
  const INITIAL_VISIBLE = 4;
  const visibleProjects = expanded
    ? activeCollection.projects
    : activeCollection.projects.slice(0, INITIAL_VISIBLE);
  const hiddenCount = Math.max(0, activeCollection.projects.length - INITIAL_VISIBLE);

  return (
    <section
      id="curated-collections"
      className="mx-auto w-full max-w-[1360px] px-4 py-12 md:px-6 md:py-16 lg:px-8"
    >
      <RevealOnScroll>
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
            {cityName ? `Curated for ${cityName}` : 'Curated Pan-India'}
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Edno Signature Collections
          </h2>
          <p className="text-sm text-muted-foreground">{activeCollection.description}</p>
        </div>
        {hiddenCount > 0 ? (
          <Link
            href={`/collections/${activeCollection.slug}${cityId ? `?city_id=${cityId}` : ''}`}
            className="inline-flex w-fit shrink-0 items-center gap-1.5 text-xs font-bold text-gold-bronze hover:underline"
          >
            View All ({activeCollection.projects.length})
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </div>

      {/* Category Tabs */}
      <div className="mb-6 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {collections.map((col) => {
          const Icon = SLUG_ICONS[col.slug] ?? Star;
          const isActive = col.slug === activeCollection.slug;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => {
                setActiveSlug(col.slug);
                setExpanded(false);
              }}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-all',
                isActive
                  ? 'border-gold bg-primary text-primary-foreground shadow-sm'
                  : 'border-border bg-card text-muted-foreground hover:border-gold hover:text-foreground',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{col.name}</span>
              <span
                className={cn(
                  'ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                  isActive
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
              >
                {col.projects.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4-Card Responsive Grid + View More */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {visibleProjects.map((p) => {
          const imageSrc = resolveMediaUrl(p.cover_image_url);
          const possessionLabel = formatPossessionStatus(p.possession_date);
          return (
            <article
              key={`${activeCollection.id}-${p.mapping_id}`}
              onClick={() => onViewProject(p.project_id)}
              className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card transition-all duration-300 ease-out will-change-transform hover:z-20 hover:-translate-y-1.5 hover:scale-[1.03] hover:border-gold hover:shadow-2xl"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-low">
                {imageSrc ? (
                  <img
                    src={imageSrc}
                    alt={formatProjectName(p.name)}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                ) : (
                  <div
                    className={cn(
                      'flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br text-muted-foreground',
                      fallbackGradient,
                    )}
                  >
                    <Building2 className="h-8 w-8 text-gold/75" />
                    <span className="text-[10px] font-semibold uppercase tracking-wider">
                      {p.project_type}
                    </span>
                  </div>
                )}

                <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-card/95 px-2 py-0.5 text-[10px] font-bold text-foreground shadow-sm backdrop-blur-sm">
                  <ActiveIcon className="h-2.5 w-2.5 text-gold-bronze" />
                  {activeCollection.name}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-1.5 p-3.5">
                <p className="truncate text-[10px] font-bold uppercase tracking-wider text-gold-bronze">
                  {p.builder_name}
                </p>
                <h3 className="line-clamp-1 text-sm font-bold text-foreground group-hover:text-gold-bronze">
                  {formatProjectName(p.name)}
                </h3>
                <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3 shrink-0 text-gold" />
                  <span className="truncate">{p.location || p.city_name}</span>
                </p>

                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                  <span className="rounded bg-surface-low px-1.5 py-0.5 text-foreground">
                    {formatAvailabilityLabel(p.available_units)}
                  </span>
                  {possessionLabel ? (
                    <span className="rounded bg-emerald-tint px-1.5 py-0.5 text-emerald-tint-foreground">
                      {possessionLabel}
                    </span>
                  ) : null}
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-border pt-2.5">
                  <span className="truncate text-xs font-bold tabular-nums text-foreground">
                    {formatPriceRangeInr(p.min_price, p.max_price)}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-gold-bronze" />
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {hiddenCount > 0 ? (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2 text-xs font-semibold text-foreground transition-colors hover:border-gold hover:bg-muted"
          >
            <span>
              {expanded ? 'Show Less' : `View More (${hiddenCount} more)`}
            </span>
            <ArrowRight
              className={cn(
                'h-3.5 w-3.5 transition-transform',
                expanded ? '-rotate-90' : 'rotate-90',
              )}
            />
          </button>
        </div>
      ) : null}
      </RevealOnScroll>
    </section>
  );
}
