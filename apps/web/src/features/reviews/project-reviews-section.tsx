'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, Star } from 'lucide-react';
import { formatRelativeTime } from '@/features/discovery/utils/format';
import { formatProjectName } from '@/lib/utils';
import {
  fetchPublicBuilderReviews,
  fetchPublicProjectReviews,
} from './reviews.api';
import { StarRatingDisplay } from './star-rating-input';

function RatingBar({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-muted-foreground">{label}</span>
        <span className="font-mono font-bold tabular-nums text-foreground">
          {value > 0 ? value.toFixed(1) : '—'}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-amber-400 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

interface ProjectReviewsSectionProps {
  projectId: number;
  projectName: string;
  builderId: number;
  builderName: string;
}

export function ProjectReviewsSection({
  projectId,
  projectName,
  builderId,
  builderName,
}: ProjectReviewsSectionProps) {
  const projectQuery = useQuery({
    queryKey: ['public', 'project-reviews', projectId],
    queryFn: () => fetchPublicProjectReviews(projectId),
  });

  const builderQuery = useQuery({
    queryKey: ['public', 'builder-reviews', builderId],
    queryFn: () => fetchPublicBuilderReviews(builderId),
  });

  const summary = projectQuery.data?.summary;
  const reviews = projectQuery.data?.reviews ?? [];
  const builderSummary = builderQuery.data?.summary;

  return (
    <section
      id="project-reviews"
      className="space-y-6 rounded-xl border border-border bg-card p-5 shadow-card md:p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 md:flex-row md:items-center">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gold-bronze">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified Ratings &amp; Reviews
          </div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            {formatProjectName(projectName)} Reviews
          </h2>
          <p className="text-xs text-muted-foreground">
            100% genuine reviews submitted exclusively by customers &amp; partners after a verified
            booking or site visit.
          </p>
        </div>

        {/* Overall Score Card */}
        <div className="flex shrink-0 items-center gap-4 rounded-xl border border-border bg-surface-low px-5 py-3">
          <div className="text-center">
            <p className="text-3xl font-extrabold leading-none tabular-nums text-foreground">
              {summary && summary.total_reviews > 0 ? summary.overall_avg.toFixed(1) : '—'}
            </p>
            <StarRatingDisplay value={summary?.overall_avg ?? 0} size="xs" className="mt-1" />
          </div>
          <div className="h-10 w-px bg-border" />
          <div className="text-xs">
            <p className="font-bold text-foreground">
              {summary?.total_reviews ?? 0}{' '}
              {(summary?.total_reviews ?? 0) === 1 ? 'Review' : 'Reviews'}
            </p>
            {builderSummary && builderSummary.total_reviews > 0 ? (
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {builderName.toUpperCase()}:{' '}
                <strong className="text-foreground">
                  {builderSummary.overall_avg.toFixed(1)}★
                </strong>{' '}
                ({builderSummary.total_reviews})
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* Category-wise Averages */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RatingBar label="Project" value={summary?.project_avg ?? 0} />
        <RatingBar label="Amenities" value={summary?.amenities_avg ?? 0} />
        <RatingBar label="Builder" value={summary?.builder_avg ?? 0} />
        <RatingBar label="Service (Visits/Bookings)" value={summary?.service_avg ?? 0} />
      </div>

      {/* Individual Verified Reviews */}
      {reviews.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface-low/50 px-4 py-8 text-center text-xs text-muted-foreground">
          <Star className="mx-auto mb-2 h-6 w-6 text-gold/60" />
          No verified reviews yet. Customers and partners automatically receive a unique rating link
          via email &amp; WhatsApp after their completed site visit or booking.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {reviews.map((r) => (
            <article
              key={r.id}
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface-low/40 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-foreground">{r.reviewer_name}</p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-tint px-2 py-0.5 text-[10px] font-bold text-emerald-tint-foreground">
                      <ShieldCheck className="h-2.5 w-2.5" />
                      Verified {r.source_type === 'booking' ? 'Booking' : 'Visit'}
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold capitalize text-muted-foreground">
                      {r.reviewer_type}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {formatRelativeTime(r.created_at)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1 rounded-md bg-card px-2 py-1 text-xs font-bold tabular-nums text-foreground shadow-sm">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {r.overall_rating.toFixed(1)}
                </div>
              </div>

              {r.comment ? (
                <p className="text-sm leading-relaxed text-foreground">{r.comment}</p>
              ) : null}

              <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-border/60 pt-2 text-[11px] text-muted-foreground tabular-nums">
                <span>Project: <strong className="text-foreground">{r.project_rating}/5</strong></span>
                <span>Amenities: <strong className="text-foreground">{r.amenities_rating}/5</strong></span>
                <span>Builder: <strong className="text-foreground">{r.builder_rating}/5</strong></span>
                <span>Service: <strong className="text-foreground">{r.service_rating}/5</strong></span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
