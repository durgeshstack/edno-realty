'use client';

import * as React from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { resolveAmenityMeta } from './amenities-catalog';

interface AmenitiesGridProps {
  amenities: string[];
  projectName?: string;
  initialCount?: number;
}

/**
 * Clean icon-card amenities grid for the public Property Detail page.
 * Displays 12 cards initially with a "View All Amenities (N) ->" toggle.
 */
export function AmenitiesGrid({
  amenities,
  projectName,
  initialCount = 12,
}: AmenitiesGridProps) {
  const [expanded, setExpanded] = React.useState(false);
  if (amenities.length === 0) return null;

  const visible = expanded ? amenities : amenities.slice(0, initialCount);
  const hasMore = amenities.length > initialCount;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold tracking-tight text-foreground">
          {projectName ? `${projectName} Top Amenities` : 'Top Amenities'}
        </h3>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {amenities.length} {amenities.length === 1 ? 'Amenity' : 'Amenities'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {visible.map((amenity) => {
          const { icon: Icon, isTop } = resolveAmenityMeta(amenity);
          return (
            <div
              key={amenity}
              className="relative flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-lg border border-border bg-portal-surface-low px-2.5 py-4 text-center transition-colors hover:border-gold/60"
            >
              {isTop ? (
                <span
                  title="Top Amenity"
                  aria-label="Top Amenity"
                  className="absolute top-0 left-2 inline-flex h-5 w-4 items-center justify-center rounded-b-sm bg-gold-bronze text-white shadow-sm"
                >
                  <Star className="h-2.5 w-2.5 fill-current" />
                </span>
              ) : null}
              <Icon className="h-6 w-6 text-foreground/80" strokeWidth={1.6} />
              <span className="line-clamp-2 text-xs font-medium leading-tight text-foreground">
                {amenity}
              </span>
            </div>
          );
        })}
      </div>

      {hasMore ? (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gold-bronze hover:underline"
        >
          {expanded
            ? 'Show Fewer Amenities'
            : `View All Amenities (${amenities.length})`}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}
