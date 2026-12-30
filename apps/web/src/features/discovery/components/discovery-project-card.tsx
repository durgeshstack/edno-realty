'use client';

import * as React from 'react';
import { Building2, MapPin, Navigation, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn, formatProjectName } from '@/lib/utils';
import type { DiscoveryProjectCardItem } from '../types/discovery.types';
import {
  formatAvailabilityLabel,
  formatPossessionStatus,
  formatPriceRangeInr,
  formatRelativeTime,
} from '../utils/format';

interface DiscoveryProjectCardProps {
  project: DiscoveryProjectCardItem;
  highlighted?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onViewDetails: (projectId: number) => void;
  onEnquire: (project: DiscoveryProjectCardItem) => void;
  onScheduleVisit: (projectId: number) => void;
}

export function DiscoveryProjectCard({
  project,
  highlighted = false,
  onMouseEnter,
  onMouseLeave,
  onViewDetails,
  onEnquire,
  onScheduleVisit,
}: DiscoveryProjectCardProps) {
  const imageSrc = resolveMediaUrl(project.cover_image_url);
  const priceLabel = formatPriceRangeInr(project.price_range.min, project.price_range.max);
  const possessionLabel = formatPossessionStatus(project.possession_date);
  const configSummary =
    project.unit_types.length > 0 ? project.unit_types.slice(0, 3).join(', ') : null;

  return (
    <Card
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={cn(
        'group relative flex h-full flex-col justify-between overflow-hidden rounded-md border border-border bg-card shadow-card transition-all duration-300 ease-out will-change-transform hover:z-20 hover:-translate-y-1.5 hover:scale-[1.03] hover:border-gold/70 hover:shadow-2xl',
        highlighted && 'border-brand ring-2 ring-brand/30',
      )}
    >
      <div>
        <button
          type="button"
          onClick={() => onViewDetails(project.id)}
          className="relative block aspect-[4/3] w-full overflow-hidden bg-surface-low text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={`${formatProjectName(project.name)} in ${project.city.name}`}
              className="h-full w-full object-cover object-center transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-portal-surface-low to-muted text-muted-foreground">
              <Building2 className="h-10 w-10 text-gold/70" />
              <span className="text-xs font-medium uppercase tracking-wider">
                {project.project_type}
              </span>
            </div>
          )}

          <div className="pointer-events-none absolute top-2.5 left-2.5 z-[2] flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-tint px-2 py-0.5 text-[11px] font-bold text-emerald-tint-foreground shadow-sm">
              <ShieldCheck className="h-3.5 w-3.5" />
              Dual-Verified
            </span>
            {project.distance_km !== null ? (
              <span className="inline-flex items-center gap-1 rounded-sm bg-primary/85 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-primary-foreground backdrop-blur-sm">
                <Navigation className="h-3 w-3" />
                {project.distance_km.toFixed(1)} km away
              </span>
            ) : null}
          </div>

          <span className="pointer-events-none absolute right-2.5 bottom-2.5 z-[2] rounded-sm border border-border/80 bg-card/95 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-foreground backdrop-blur-sm">
            {formatRelativeTime(project.updated_at)}
          </span>
        </button>

        <div className="flex flex-col gap-1.5 p-4 md:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
              {project.builder.name}
            </span>
            <span className="shrink-0 rounded-full bg-portal-surface-low px-2 py-0.5 text-[11px] font-semibold capitalize text-muted-foreground">
              {project.project_type}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onViewDetails(project.id)}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <h3 className="line-clamp-1 text-lg font-bold leading-snug tracking-tight text-foreground transition-colors group-hover:text-gold-bronze">
              {formatProjectName(project.name)}
            </h3>
          </button>

          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-gold" />
            <span className="truncate">
              {project.location ? `${project.location}, ${project.city.name}` : project.city.name}
            </span>
          </p>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {formatAvailabilityLabel(project.available_units)}
            </span>
            {possessionLabel ? (
              <>
                <span aria-hidden="true">•</span>
                <span className="font-medium text-emerald-verified">{possessionLabel}</span>
              </>
            ) : null}
            {configSummary ? (
              <>
                <span aria-hidden="true">•</span>
                <span className="truncate">{configSummary}</span>
              </>
            ) : null}
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-border/70 pt-2.5">
            <span className="truncate font-mono text-[11px] tabular-nums text-muted-foreground">
              {project.rera_number || project.project_code}
            </span>
            <div className="shrink-0 text-right">
              <span className="text-[11px] font-semibold uppercase text-muted-foreground">
                Price{' '}
              </span>
              <span className="text-base font-bold tabular-nums text-foreground">
                {priceLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-border bg-portal-surface-low/60 px-4 py-3 md:px-5">
        <button
          type="button"
          onClick={() => onViewDetails(project.id)}
          className="text-xs font-bold text-foreground transition-colors hover:text-gold-bronze"
        >
          View Details →
        </button>
        <button
          type="button"
          onClick={() => onEnquire(project)}
          className="text-xs font-bold text-gold-bronze hover:underline"
        >
          Enquire Now
        </button>
        <button
          type="button"
          onClick={() => onScheduleVisit(project.id)}
          className="text-xs font-bold text-emerald-verified hover:underline"
        >
          Site Visit
        </button>
      </footer>
    </Card>
  );
}
