'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { resolveMediaUrl } from '@/lib/api-client';
import { fetchActiveFestivalPoster, type FestivalPoster } from './festival-posters.api';

function getDismissKey(poster: FestivalPoster, surface: 'modal' | 'banner'): string {
  return `edno_festival_dismissed:${poster.id}:${poster.updated_at}:${surface}`;
}

function isDismissed(poster: FestivalPoster, surface: 'modal' | 'banner'): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.sessionStorage.getItem(getDismissKey(poster, surface)) === '1';
  } catch {
    return false;
  }
}

function markDismissed(poster: FestivalPoster, surface: 'modal' | 'banner'): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(getDismissKey(poster, surface), '1');
  } catch {
    // Ignore storage quota errors
  }
}

function CtaLink({
  href,
  label,
  onClick,
  className,
}: {
  href: string;
  label: string;
  onClick?: () => void;
  className?: string;
}) {
  const isExternal = href.startsWith('http://') || href.startsWith('https://');
  if (isExternal) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        className={className}
      >
        <span>{label}</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </a>
    );
  }
  return (
    <Link href={href} onClick={onClick} className={className}>
      <span>{label}</span>
      <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}

/**
 * Displays the currently active festival poster as a top banner, modal popup,
 * or both — dismissed once per browser session per poster version.
 */
export function FestivalPosterHost() {
  const { data: poster } = useQuery({
    queryKey: ['public', 'festival-poster', 'active'],
    queryFn: fetchActiveFestivalPoster,
    staleTime: 60_000,
    retry: 0,
  });

  const [showModal, setShowModal] = React.useState(false);
  const [showBanner, setShowBanner] = React.useState(false);

  React.useEffect(() => {
    if (!poster) {
      setShowModal(false);
      setShowBanner(false);
      return;
    }

    const wantsModal = poster.display_type === 'modal' || poster.display_type === 'both';
    const wantsBanner = poster.display_type === 'banner' || poster.display_type === 'both';

    setShowModal(wantsModal && !isDismissed(poster, 'modal'));
    setShowBanner(wantsBanner && !isDismissed(poster, 'banner'));
  }, [poster]);

  if (!poster) return null;

  const imageSrc = poster.image_url ? resolveMediaUrl(poster.image_url) : null;

  const dismissModal = () => {
    markDismissed(poster, 'modal');
    setShowModal(false);
  };

  const dismissBanner = () => {
    markDismissed(poster, 'banner');
    setShowBanner(false);
  };

  return (
    <>
      {showBanner ? (
        <div
          role="region"
          aria-label="Festival announcement"
          className="relative z-40 border-b border-border bg-active-tint text-foreground"
        >
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs md:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-badge text-indigo-badge-foreground">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 truncate">
                <span className="font-semibold text-foreground">{poster.title}</span>
                {poster.subtitle ? (
                  <span className="ml-2 hidden text-muted-foreground sm:inline">
                    {poster.subtitle}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {poster.cta_label && poster.cta_url ? (
                <CtaLink
                  href={poster.cta_url}
                  label={poster.cta_label}
                  className="inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                />
              ) : null}
              <button
                type="button"
                aria-label="Dismiss festival banner"
                onClick={dismissBanner}
                className="rounded p-1 text-muted-foreground transition-colors hover:bg-surface-high/60 hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <Dialog
        open={showModal}
        onOpenChange={(open) => {
          if (!open) dismissModal();
        }}
      >
        <DialogContent className="max-w-md overflow-hidden p-0">
          {imageSrc ? (
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-surface-low">
              <img
                src={imageSrc}
                alt={poster.title}
                className="h-full w-full object-cover"
              />
            </div>
          ) : null}

          <div className="space-y-3 p-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-badge px-2.5 py-0.5 text-[11px] font-semibold text-indigo-badge-foreground">
              <Sparkles className="h-3 w-3" />
              Special Announcement
            </span>

            <div className="space-y-1">
              <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                {poster.title}
              </DialogTitle>
              {poster.subtitle ? (
                <DialogDescription className="text-[13px] leading-relaxed text-muted-foreground">
                  {poster.subtitle}
                </DialogDescription>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={dismissModal}>
                Close
              </Button>
              {poster.cta_label && poster.cta_url ? (
                <Button asChild size="sm">
                  <CtaLink
                    href={poster.cta_url}
                    label={poster.cta_label}
                    onClick={dismissModal}
                  />
                </Button>
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
