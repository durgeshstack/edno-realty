'use client';

import * as React from 'react';
import {
  Building2,
  Car,
  FileText,
  Layers,
  Loader2,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { resolveMediaUrl } from '@/lib/api-client';
import { formatProjectName } from '@/lib/utils';
import { fetchDiscoveryProjectDetail } from '../api/discovery.api';
import type { DiscoveryProjectDetailData } from '../types/discovery.types';
import {
  formatAvailabilityLabel,
  formatDisplayDate,
  formatPossessionStatus,
  formatPriceRangeInr,
  formatRelativeTime,
} from '../utils/format';

interface ProjectDetailDrawerProps {
  projectId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEnquire: (project: { id: number; name: string; cityId: number; cityName: string }) => void;
}

export function ProjectDetailDrawer({
  projectId,
  open,
  onOpenChange,
  onEnquire,
}: ProjectDetailDrawerProps) {
  const [detail, setDetail] = React.useState<DiscoveryProjectDetailData | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [activeImage, setActiveImage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !projectId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchDiscoveryProjectDetail(projectId)
      .then((data) => {
        if (cancelled) return;
        setDetail(data);
        setActiveImage(data.cover_image_url);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load project details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, projectId]);

  const images = React.useMemo(
    () => (detail?.media ?? []).filter((m) => m.media_type === 'image'),
    [detail],
  );
  const documents = React.useMemo(
    () => (detail?.media ?? []).filter((m) => m.media_type !== 'image'),
    [detail],
  );

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        side="right"
        className="w-full max-w-2xl overflow-y-auto border-l border-border bg-card p-0"
      >
        <div className="sticky top-0 z-20 border-b border-border bg-card/95 px-6 py-4 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-tint px-2 py-0.5 text-[11px] font-bold text-emerald-tint-foreground">
              <ShieldCheck className="h-3.5 w-3.5" />
              Dual-Verified
            </span>
            {detail?.rera_number ? (
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {detail.rera_number}
              </span>
            ) : null}
            {detail?.updated_at ? (
              <span className="rounded-sm border border-border bg-portal-surface-low px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                {formatRelativeTime(detail.updated_at)}
              </span>
            ) : null}
          </div>
          <DrawerHeader className="mt-1.5 pr-8">
            <DrawerTitle className="text-xl font-bold tracking-tight">
              {detail?.name ? formatProjectName(detail.name) : 'Project Details'}
            </DrawerTitle>
          </DrawerHeader>
        </div>

        <div className="space-y-6 p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-sm">Loading verified project dossier...</p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center text-sm text-destructive">
              {error}
            </div>
          ) : detail ? (
            <>
              {/* Gallery */}
              <div className="space-y-2.5">
                <div className="relative h-64 overflow-hidden rounded-xl bg-portal-surface-low sm:h-72">
                  {activeImage ? (
                    <img
                      src={resolveMediaUrl(activeImage)}
                      alt={detail.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <Building2 className="h-12 w-12 text-gold/70" />
                    </div>
                  )}
                </div>

                {images.length > 1 ? (
                  <div className="grid grid-cols-4 gap-2">
                    {images.slice(0, 4).map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setActiveImage(img.url)}
                        className={`h-16 overflow-hidden rounded-lg border transition-colors ${
                          activeImage === img.url
                            ? 'border-gold ring-2 ring-gold/30'
                            : 'border-border hover:border-gold'
                        }`}
                      >
                        <img
                          src={resolveMediaUrl(img.url)}
                          alt={img.label || detail.name}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Summary & Price */}
              <div className="space-y-3 border-b border-border pb-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gold-bronze">
                      {detail.builder.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                      <MapPin className="h-4 w-4 shrink-0 text-gold" />
                      {detail.location ? `${detail.location}, ${detail.city.name}` : detail.city.name}
                    </p>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="block text-[11px] font-semibold uppercase text-muted-foreground">
                      Price Range
                    </span>
                    <span className="text-xl font-bold tabular-nums text-foreground">
                      {formatPriceRangeInr(detail.price_range.min, detail.price_range.max)}
                    </span>
                  </div>
                </div>

                {detail.description ? (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {detail.description}
                  </p>
                ) : null}

                <div className="flex flex-wrap gap-3 pt-1 text-xs font-medium text-muted-foreground">
                  <span className="rounded-full bg-portal-surface-low px-3 py-1 capitalize text-foreground">
                    {detail.project_type}
                  </span>
                  <span className="rounded-full bg-portal-surface-low px-3 py-1 text-foreground">
                    {formatAvailabilityLabel(detail.available_units)}
                  </span>
                  {formatPossessionStatus(detail.possession_date) ? (
                    <span className="rounded-full bg-emerald-tint px-3 py-1 font-semibold text-emerald-tint-foreground">
                      {formatPossessionStatus(detail.possession_date)}
                    </span>
                  ) : null}
                  {detail.total_towers ? (
                    <span className="rounded-full bg-portal-surface-low px-3 py-1 text-foreground">
                      {detail.total_towers} {detail.total_towers === 1 ? 'Tower' : 'Towers'}
                    </span>
                  ) : null}
                  {formatDisplayDate(detail.launch_date) ? (
                    <span className="rounded-full bg-portal-surface-low px-3 py-1 text-foreground">
                      Launched {formatDisplayDate(detail.launch_date)}
                    </span>
                  ) : null}
                  {detail.total_floors ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-portal-surface-low px-3 py-1 text-foreground">
                      <Layers className="h-3.5 w-3.5 text-gold" />
                      {detail.total_floors} Floors
                    </span>
                  ) : null}
                  {detail.parking ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-portal-surface-low px-3 py-1 text-foreground">
                      <Car className="h-3.5 w-3.5 text-gold" />
                      {detail.parking}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Price List Preview */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                  Price List &amp; Configurations
                </h3>
                {detail.unit_configurations.length > 0 ? (
                  <div className="overflow-hidden rounded-xl border border-border">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className="border-b border-border bg-portal-surface-low">
                        <tr>
                          <th className="px-4 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Configuration
                          </th>
                          <th className="px-4 py-2.5 text-[11px] font-bold uppercase text-muted-foreground">
                            Area (sq. ft.)
                          </th>
                          <th className="px-4 py-2.5 text-right text-[11px] font-bold uppercase text-muted-foreground">
                            Indicative Price
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {detail.unit_configurations.map((cfg) => (
                          <tr key={cfg.unit_type}>
                            <td className="px-4 py-2.5 font-semibold text-foreground">
                              {cfg.unit_type}
                              <span className="ml-2 text-xs font-normal text-muted-foreground">
                                ({cfg.available_count} avail.)
                              </span>
                            </td>
                            <td className="px-4 py-2.5 tabular-nums text-muted-foreground">
                              {cfg.min_area_sqft && cfg.max_area_sqft
                                ? cfg.min_area_sqft === cfg.max_area_sqft
                                  ? `${cfg.min_area_sqft.toLocaleString('en-IN')}`
                                  : `${cfg.min_area_sqft.toLocaleString('en-IN')} – ${cfg.max_area_sqft.toLocaleString('en-IN')}`
                                : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-foreground">
                              {formatPriceRangeInr(cfg.min_price, cfg.max_price)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Unit pricing is shared upon enquiry with our advisory team.
                  </p>
                )}
              </div>

              {/* Key Highlights */}
              {detail.key_highlights && detail.key_highlights.length > 0 ? (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                    Key Highlights
                  </h3>
                  <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {detail.key_highlights.map((point, idx) => (
                      <li
                        key={`${point}-${idx}`}
                        className="flex items-start gap-2 rounded-lg border border-border bg-portal-surface-low px-3 py-1.5 text-xs font-medium text-foreground"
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

              {/* Amenities */}
              {detail.amenities.length > 0 ? (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                    Amenities
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {detail.amenities.map((a) => (
                      <span
                        key={a}
                        className="rounded-lg border border-border bg-portal-surface-low px-3 py-1 text-xs font-medium text-foreground"
                      >
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Brochures / Floor plans */}
              {documents.length > 0 ? (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
                    Floor Plans &amp; Brochures
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {documents.map((doc) => (
                      <a
                        key={doc.id}
                        href={resolveMediaUrl(doc.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-xl border border-border bg-portal-surface-low/60 p-3 text-left transition-colors hover:border-gold"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {doc.label || doc.file_name || 'Project Document'}
                          </p>
                          <p className="text-xs capitalize text-muted-foreground">
                            {doc.media_type.replace(/_/g, ' ')}
                          </p>
                        </div>
                        <FileText className="h-5 w-5 shrink-0 text-gold" />
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Offline Finalization Guarantee + CTA */}
              <div className="space-y-3 rounded-xl border border-border bg-portal-surface-low p-4">
                <div className="flex items-start gap-2.5 text-xs text-muted-foreground">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-verified" />
                  <p>
                    Zero portal booking payments. All site visits are guided and final bookings are
                    completed offline directly at the builder&apos;s office.
                  </p>
                </div>
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  onClick={() =>
                    onEnquire({
                      id: detail.id,
                      name: detail.name,
                      cityId: detail.city.id,
                      cityName: detail.city.name,
                    })
                  }
                >
                  Enquire Now &amp; Schedule Site Visit
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
