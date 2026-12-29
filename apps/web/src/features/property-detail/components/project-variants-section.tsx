'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, FileText, Video } from 'lucide-react';
import type { ApiSuccessResponse } from '@real-estate/shared';
import { Button } from '@/components/ui/button';
import { apiClient, resolveMediaUrl } from '@/lib/api-client';
import { formatAvailabilityLabel } from '@/features/discovery/utils/format';
import type { ProjectConfigurationItem } from '@/features/builder-projects/components/project-configurations-tab';

function fmtPrice(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '';
  if (v >= 10000000) return `₹${(v / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
  if (v >= 100000) return `₹${(v / 100000).toFixed(2).replace(/\.00$/, '')} L`;
  return `₹${v.toLocaleString('en-IN')}`;
}

export function ProjectVariantsSection({
  projectId,
  onEnquire,
}: {
  projectId: number;
  onEnquire: () => void;
}) {
  const configsQuery = useQuery({
    queryKey: ['project-configurations', projectId],
    queryFn: async () =>
      (
        await apiClient.get<ApiSuccessResponse<ProjectConfigurationItem[]>>(
          `/project-configurations/projects/${projectId}`,
        )
      ).data,
  });

  const variants = configsQuery.data ?? [];
  if (configsQuery.isLoading || variants.length === 0) return null;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-card-inner">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
          Available Configurations
        </span>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Variants &amp; Pricing
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {variants.map((v) => {
          const displayPrice = v.total_price ?? v.price_min ?? v.price_max;
          const priceLabel =
            v.total_price !== null
              ? fmtPrice(v.total_price)
              : v.price_min !== null && v.price_max !== null
                ? `${fmtPrice(v.price_min)} – ${fmtPrice(v.price_max)}`
                : displayPrice !== null
                  ? fmtPrice(displayPrice)
                  : 'Price on request';
          const superBuiltup = v.super_builtup_area_sqft ?? v.area_max_sqft ?? v.area_min_sqft;
          const carpet = v.carpet_area_sqft ?? v.area_min_sqft;
          const areaLabel =
            superBuiltup !== null
              ? `Super Built-up: ${superBuiltup} sqft${carpet !== null && carpet !== superBuiltup ? ` · Carpet: ${carpet} sqft` : ''}`
              : null;

          return (
            <div
              key={v.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-portal-surface-low/60 p-4 transition-colors hover:border-gold"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-foreground">{v.variant_name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {v.unit_type ? `${v.unit_type} · ` : ''}
                      {formatAvailabilityLabel(v.available_units)}
                    </p>
                    {areaLabel ? (
                      <p className="text-xs text-muted-foreground">{areaLabel}</p>
                    ) : null}
                  </div>
                </div>
                <p className="text-lg font-extrabold text-primary">{priceLabel}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                {v.reference_doc_url ? (
                  <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                    <a
                      href={resolveMediaUrl(v.reference_doc_url)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      View Floor Plan
                    </a>
                  </Button>
                ) : null}
                {v.video_link ? (
                  <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                    <a href={v.video_link} target="_blank" rel="noopener noreferrer">
                      <Video className="h-3.5 w-3.5" />
                      Watch Video
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                ) : null}
                <Button size="sm" className="ml-auto h-8 text-xs" onClick={onEnquire}>
                  Enquire
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
