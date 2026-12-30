'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, ShieldCheck, Star, Trash2 } from 'lucide-react';
import { feedbackModal } from '@/components/common/feedback-modal';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/states';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatRelativeTime } from '@/features/discovery/utils/format';
import { cn, formatProjectName } from '@/lib/utils';
import {
  deleteAdminReview,
  fetchAdminReviews,
  moderateAdminReview,
  type ReviewItem,
} from './reviews.api';
import { StarRatingDisplay } from './star-rating-input';

export function ReviewsAdminPage({
  title = 'Reviews & Ratings',
  description = 'View verified Customer & Partner reviews. Publish, hide, or remove inappropriate reviews.',
}: {
  title?: string;
  description?: string;
}) {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'published' | 'hidden'>('all');
  const [busyId, setBusyId] = React.useState<number | null>(null);

  const reviewsQuery = useQuery({
    queryKey: ['admin', 'reviews', statusFilter],
    queryFn: () => fetchAdminReviews({ status: statusFilter }),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'reviews'] });
    void qc.invalidateQueries({ queryKey: ['public', 'project-reviews'] });
    void qc.invalidateQueries({ queryKey: ['public', 'builder-reviews'] });
  };

  const handleToggle = async (r: ReviewItem) => {
    const next = r.status === 'published' ? 'hidden' : 'published';
    setBusyId(r.id);
    try {
      await moderateAdminReview(r.id, next);
      invalidate();
      feedbackModal.success({
        title: next === 'published' ? 'Review published' : 'Review hidden',
        description: `Review by ${r.reviewer_name} is now ${next}.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to update review status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (r: ReviewItem) => {
    setBusyId(r.id);
    try {
      await deleteAdminReview(r.id);
      invalidate();
      feedbackModal.success({
        title: 'Review deleted',
        description: `Review by ${r.reviewer_name} has been removed.`,
      });
    } catch (err) {
      feedbackModal.error({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete review.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const reviews = reviewsQuery.data ?? [];

  return (
    <PageContainer>
      <PageHeader title={title} description={description} />

      <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-border pb-3">
        {(['all', 'published', 'hidden'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={cn(
              'rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition-colors',
              statusFilter === tab
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {reviewsQuery.isLoading ? (
        <LoadingState label="Loading reviews..." />
      ) : reviewsQuery.isError ? (
        <ErrorState
          title="Unable to load reviews"
          description="Please check your connection and try again."
          onRetry={() => void reviewsQuery.refetch()}
        />
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={<Star className="h-6 w-6 text-muted-foreground" />}
          title="No reviews yet"
          description="Verified reviews submitted after confirmed bookings or completed site visits will appear here."
        />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <Card key={r.id} className="flex flex-col gap-3 border border-border p-4 md:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize',
                        r.status === 'published'
                          ? 'bg-emerald-badge text-emerald-badge-foreground'
                          : 'bg-slate-badge text-slate-badge-foreground',
                      )}
                    >
                      {r.status}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold-tint px-2 py-0.5 text-[10px] font-bold text-gold-tint-foreground">
                      <ShieldCheck className="h-3 w-3" />
                      Verified {r.source_type === 'booking' ? 'Booking' : 'Visit'}
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold capitalize text-muted-foreground">
                      {r.reviewer_type}
                    </span>
                    <span className="text-xs font-bold text-foreground">
                      {formatProjectName(r.project_name)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      · {r.builder_name.toUpperCase()} · {r.city_name}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <strong className="text-foreground">{r.reviewer_name}</strong>
                    <StarRatingDisplay value={r.overall_rating} size="xs" />
                    <span className="font-mono font-bold text-foreground">
                      {r.overall_rating.toFixed(1)}
                    </span>
                    <span>· {formatRelativeTime(r.created_at)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === r.id}
                    onClick={() => void handleToggle(r)}
                  >
                    {r.status === 'published' ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Publish
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    disabled={busyId === r.id}
                    onClick={() => void handleDelete(r)}
                    aria-label="Delete review"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {r.comment ? (
                <p className="rounded-lg bg-surface-low px-4 py-2.5 text-sm text-foreground">
                  {r.comment}
                </p>
              ) : null}

              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground tabular-nums">
                <span>Project: <strong className="text-foreground">{r.project_rating}/5</strong></span>
                <span>Amenities: <strong className="text-foreground">{r.amenities_rating}/5</strong></span>
                <span>Builder: <strong className="text-foreground">{r.builder_rating}/5</strong></span>
                <span>Service: <strong className="text-foreground">{r.service_rating}/5</strong></span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
