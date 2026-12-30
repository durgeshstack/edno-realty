'use client';

import * as React from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { EdnoAnimatedButton } from '@/components/common/edno-animated-button';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { AdvertisementItem } from './advertisements.api';

interface HeroEntry {
  key: string;
  ad: AdvertisementItem;
  kind: 'image' | 'video';
  src: string;
  poster?: string | null;
  title: string;
  subtitle: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
}

function flattenAdsToEntries(ads: AdvertisementItem[]): HeroEntry[] {
  const entries: HeroEntry[] = [];
  for (const ad of ads) {
    if (ad.ad_type === 'video' && ad.video_url) {
      entries.push({
        key: `ad-${ad.id}-video`,
        ad,
        kind: 'video',
        src: resolveMediaUrl(ad.video_url) ?? ad.video_url,
        poster: ad.video_poster_url ? resolveMediaUrl(ad.video_poster_url) : null,
        title: ad.title,
        subtitle: ad.subtitle,
        ctaLabel: ad.cta_label,
        ctaUrl: ad.cta_url,
      });
    } else if (ad.ad_type === 'carousel' && ad.slides.length > 0) {
      for (const slide of ad.slides) {
        entries.push({
          key: `ad-${ad.id}-slide-${slide.id}`,
          ad,
          kind: 'image',
          src: resolveMediaUrl(slide.image_url) ?? slide.image_url,
          title: slide.caption || ad.title,
          subtitle: ad.subtitle,
          ctaLabel: slide.cta_label || ad.cta_label,
          ctaUrl: slide.cta_url || ad.cta_url,
        });
      }
    }
  }
  return entries;
}

interface HeroAdvertisementShowcaseProps {
  ads: AdvertisementItem[];
  /** Search bar + filter content overlaid cleanly at the bottom of the hero */
  overlayContent: React.ReactNode;
}

export function HeroAdvertisementShowcase({
  ads,
  overlayContent,
}: HeroAdvertisementShowcaseProps) {
  const entries = React.useMemo(() => flattenAdsToEntries(ads), [ads]);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [interactionTick, setInteractionTick] = React.useState(0);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [entries.length]);

  const current = entries[activeIndex] ?? entries[0];

  React.useEffect(() => {
    if (entries.length <= 1 || !current) return;
    // Automatically advance slides (5s for images, 12s for videos).
    // Resets cleanly whenever the user clicks prev/next/dot controls.
    const delayMs = current.kind === 'video' ? 12000 : 5000;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % entries.length);
    }, delayMs);
    return () => window.clearInterval(timer);
  }, [current, entries.length, interactionTick]);

  const goToIndex = (nextIndex: number) => {
    setActiveIndex((nextIndex + entries.length) % entries.length);
    setInteractionTick((t) => t + 1);
  };

  if (!current) return null;

  const isExternalUrl = current.ctaUrl ? /^https?:\/\//i.test(current.ctaUrl) : false;

  return (
    <section
      className="relative z-20 flex min-h-[540px] flex-col justify-end overflow-hidden bg-slate-950 pt-20 pb-10 md:min-h-[580px] md:pb-12"
    >
      {/* Background rotating media */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {entries.map((entry, idx) => {
          const isActive = idx === activeIndex;
          return (
            <div
              key={entry.key}
              className={cn(
                'absolute inset-0 transition-opacity duration-700 ease-in-out',
                isActive ? 'opacity-100' : 'opacity-0',
              )}
              aria-hidden={!isActive}
            >
              {entry.kind === 'video' ? (
                <video
                  src={entry.src}
                  poster={entry.poster ?? undefined}
                  autoPlay={isActive}
                  muted
                  loop
                  playsInline
                  className="h-full w-full object-cover"
                />
              ) : (
                <img
                  src={entry.src}
                  alt={entry.title}
                  className="h-full w-full object-cover"
                />
              )}
            </div>
          );
        })}

        {/* Luxury dark gradient scrim so text + search bar always stay readable */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#090D16]/40 via-[#090D16]/55 to-[#090D16]/95"
        />
      </div>

      {/* Left / Right carousel controls when multiple entries exist */}
      {entries.length > 1 ? (
        <>
          <button
            type="button"
            aria-label="Previous advertisement"
            onClick={() => goToIndex(activeIndex - 1)}
            className="absolute top-1/2 left-3 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/55 text-white backdrop-blur-sm transition-colors hover:border-gold hover:bg-slate-950/80 md:left-5"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next advertisement"
            onClick={() => goToIndex(activeIndex + 1)}
            className="absolute top-1/2 right-3 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/55 text-white backdrop-blur-sm transition-colors hover:border-gold hover:bg-slate-950/80 md:right-5"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </>
      ) : null}

      {/* Foreground Ad Headline + Overlaid Search Bar */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-col gap-6 px-4 md:px-6 lg:px-8">
        <div className="max-w-3xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-slate-950/70 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gold backdrop-blur-sm">
              Featured
              {current.ad.builder_name ? ` · ${current.ad.builder_name.toUpperCase()}` : ''}
            </span>
            {current.ad.city_name ? (
              <span className="rounded-full border border-white/20 bg-slate-950/60 px-2.5 py-1 text-[10px] font-semibold text-white/90 backdrop-blur-sm">
                {current.ad.city_name}
              </span>
            ) : null}
          </div>

          <h1 className="text-3xl font-bold leading-[1.15] tracking-tight text-[#F8FAFC] sm:text-5xl lg:text-[48px]">
            {current.title}
          </h1>

          {current.subtitle ? (
            <p className="max-w-2xl text-sm leading-relaxed text-[#E2E8F0] md:text-base">
              {current.subtitle}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {current.ctaUrl ? (
              isExternalUrl ? (
                <a
                  href={current.ctaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="edno-galaxy-btn h-10 rounded-full px-5 text-xs font-semibold"
                >
                  <span className="edno-galaxy-btn__content">
                    <span>{current.ctaLabel || 'Explore Now'}</span>
                    <ArrowRight className="edno-galaxy-btn__icon h-3.5 w-3.5" />
                  </span>
                  <span className="edno-galaxy-btn__stars" aria-hidden="true" />
                </a>
              ) : (
                <EdnoAnimatedButton
                  href={current.ctaUrl}
                  action="next"
                  className="rounded-full"
                >
                  {current.ctaLabel || 'Explore Now'}
                </EdnoAnimatedButton>
              )
            ) : null}

            {entries.length > 1 ? (
              <div className="flex items-center gap-1.5 rounded-full bg-slate-950/50 px-2.5 py-1.5 backdrop-blur-sm">
                {entries.map((e, idx) => (
                  <button
                    key={e.key}
                    type="button"
                    aria-label={`Show ad slide ${idx + 1}`}
                    onClick={() => goToIndex(idx)}
                    className={cn(
                      'h-1.5 rounded-full transition-all',
                      idx === activeIndex
                        ? 'w-5 bg-gold'
                        : 'w-1.5 bg-white/45 hover:bg-white/80',
                    )}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {/* Overlaid Search Bar + City Filter */}
        {overlayContent}
      </div>
    </section>
  );
}
