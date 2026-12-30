'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ShieldCheck, Star } from 'lucide-react';
import { EdnoLogo } from '@/components/common/edno-logo';
import { ErrorState, LoadingState } from '@/components/common/states';
import { ThemeSwitcher } from '@/components/common/theme-switcher';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatProjectName } from '@/lib/utils';
import { fetchReviewInvite, submitReviewByToken } from './reviews.api';
import { StarRatingInput } from './star-rating-input';

export function ReviewSubmitPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';

  const [projectRating, setProjectRating] = React.useState(0);
  const [amenitiesRating, setAmenitiesRating] = React.useState(0);
  const [builderRating, setBuilderRating] = React.useState(0);
  const [serviceRating, setServiceRating] = React.useState(0);
  const [comment, setComment] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const inviteQuery = useQuery({
    queryKey: ['public', 'review-invite', token],
    queryFn: () => fetchReviewInvite(token),
    enabled: Boolean(token),
    retry: false,
  });

  const invite = inviteQuery.data;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!projectRating || !amenitiesRating || !builderRating || !serviceRating) {
      setError('Please select a 1–5 star rating for Project, Amenities, Builder, and Service.');
      return;
    }

    setSubmitting(true);
    try {
      await submitReviewByToken(token, {
        project_rating: projectRating,
        amenities_rating: amenitiesRating,
        builder_rating: builderRating,
        service_rating: serviceRating,
        comment: comment.trim() || null,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-portal-surface text-foreground">
      <header className="border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Link href="/" aria-label="EDNO Realty Home">
            <EdnoLogo className="h-9" />
          </Link>
          <ThemeSwitcher />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10">
        {!token ? (
          <ErrorState
            title="Review link missing"
            description="Please open the unique review link sent to your email or WhatsApp after your booking or site visit."
          />
        ) : inviteQuery.isLoading ? (
          <LoadingState label="Verifying your review invitation..." />
        ) : inviteQuery.isError || !invite ? (
          <ErrorState
            title="Invalid review link"
            description="This review link could not be verified. Please check the link from your email or WhatsApp."
          />
        ) : done || invite.already_submitted ? (
          <Card className="space-y-4 border border-border p-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-tint text-emerald-tint-foreground">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Thank You for Your Feedback!</h1>
            <p className="text-sm text-muted-foreground">
              Your verified review for <strong>{formatProjectName(invite.project_name)}</strong> has
              been recorded and helps future buyers make informed decisions.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <Button asChild>
                <Link href={`/projects/${invite.project_id}#project-reviews`}>
                  View Project Reviews
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/">Back to Home</Link>
              </Button>
            </div>
          </Card>
        ) : invite.expired ? (
          <ErrorState
            title="Review link expired"
            description="This review link has expired (valid for 30 days). Thank you for visiting with EDNO Realty!"
          />
        ) : (
          <Card className="space-y-6 border border-border p-6 md:p-8">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-tint px-3 py-1 text-[11px] font-bold text-emerald-tint-foreground">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified {invite.source_type === 'booking' ? 'Booking' : 'Site Visit'} Review
              </div>
              <h1 className="text-2xl font-bold tracking-tight">
                Rate {formatProjectName(invite.project_name)}
              </h1>
              <p className="text-sm text-muted-foreground">
                Hi <strong>{invite.reviewer_name}</strong> ({invite.reviewer_type === 'partner' ? 'Partner / Broker' : 'Customer'}), share your honest rating for{' '}
                <strong>{invite.builder_name.toUpperCase()}</strong> in {invite.city_name}.
              </p>
            </div>

            {error ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs font-medium text-destructive">
                {error}
              </div>
            ) : null}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
              <StarRatingInput
                label="Project"
                description="Location, layout, build quality & overall value"
                value={projectRating}
                onChange={setProjectRating}
              />
              <StarRatingInput
                label="Amenities"
                description="Clubhouse, security, parking, green spaces & facilities"
                value={amenitiesRating}
                onChange={setAmenitiesRating}
              />
              <StarRatingInput
                label="Builder"
                description="Transparency, reputation, RERA compliance & professionalism"
                value={builderRating}
                onChange={setBuilderRating}
              />
              <StarRatingInput
                label="Service"
                description="Sales team support, communication & visit/booking experience"
                value={serviceRating}
                onChange={setServiceRating}
              />

              <div className="space-y-1.5 pt-2">
                <Label htmlFor="review-comment">Your Review (Optional)</Label>
                <Textarea
                  id="review-comment"
                  rows={4}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share highlights from your visit or booking experience..."
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button asChild variant="outline">
                  <Link href={`/projects/${invite.project_id}`}>Cancel</Link>
                </Button>
                <Button type="submit" disabled={submitting}>
                  <Star className="h-4 w-4" />
                  {submitting ? 'Submitting...' : 'Submit Verified Review'}
                </Button>
              </div>
            </form>
          </Card>
        )}
      </main>
    </div>
  );
}
