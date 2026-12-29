'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { resolveMediaUrl } from '@/lib/api-client';
import type { FestiveBannerPlacement, FestiveCampaign, FestiveThemeKey } from './festive-themes.api';

function getDismissKey(campaign: FestiveCampaign): string {
  return `edno_festive_banner_dismissed:${campaign.id}:${campaign.updated_at}`;
}

function isDismissed(campaign: FestiveCampaign): boolean {
  if (!campaign.is_dismissible || typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(getDismissKey(campaign)) === '1';
  } catch {
    return false;
  }
}

function markDismissed(campaign: FestiveCampaign): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(getDismissKey(campaign), '1');
  } catch {
    // Ignore storage errors
  }
}

export function AnimatedFestiveIcon({
  themeKey,
  gifUrl,
}: {
  themeKey: FestiveThemeKey;
  gifUrl?: string | null;
}) {
  if (gifUrl) {
    return (
      <img
        src={resolveMediaUrl(gifUrl)}
        alt=""
        aria-hidden="true"
        className="h-5 w-5 shrink-0 rounded-sm object-contain"
      />
    );
  }

  if (themeKey === 'diwali') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 shrink-0 overflow-visible" aria-hidden="true">
        <circle cx="12" cy="8" r="5" fill="#F59E0B" className="festive-diya-glow opacity-35" />
        <path
          d="M12 3C13.8 5.8 14.5 7.5 14.5 9C14.5 10.4 13.4 11.5 12 11.5C10.6 11.5 9.5 10.4 9.5 9C9.5 7.5 10.2 5.8 12 3Z"
          fill="#F59E0B"
          className="festive-diya-flame origin-bottom"
        />
        <path
          d="M12 6C12.9 7.4 13.2 8.3 13.2 9.1C13.2 9.8 12.7 10.4 12 10.4C11.3 10.4 10.8 9.8 10.8 9.1C10.8 8.3 11.1 7.4 12 6Z"
          fill="#FEF3C7"
        />
        <path d="M4.5 13.5H19.5C18.8 17.3 15.8 19.5 12 19.5C8.2 19.5 5.2 17.3 4.5 13.5Z" fill="#B45309" />
      </svg>
    );
  }

  if (themeKey === 'holi') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 shrink-0 overflow-visible" aria-hidden="true">
        <circle cx="8" cy="9" r="5" fill="#EC4899" className="festive-holi-bloom opacity-85" />
        <circle cx="16" cy="9" r="4.5" fill="#14B8A6" className="festive-holi-bloom opacity-85" />
        <circle cx="12" cy="15.5" r="4.5" fill="#FACC15" className="festive-holi-bloom opacity-90" />
        <circle cx="16.5" cy="15" r="2.2" fill="#F97316" className="festive-spark-b" />
      </svg>
    );
  }

  if (themeKey === 'republic_day' || themeKey === 'independence_day') {
    return (
      <span
        aria-hidden="true"
        className="inline-flex h-4 w-6 shrink-0 flex-col overflow-hidden rounded-[2px] border border-border"
      >
        <span className="flex-1 bg-[#FF9933]" />
        <span className="flex flex-1 items-center justify-center bg-white">
          <span className="h-1 w-1 rounded-full bg-[#000080]" />
        </span>
        <span className="flex-1 bg-[#138808]" />
      </span>
    );
  }

  if (themeKey === 'christmas') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 shrink-0" aria-hidden="true">
        <path d="M12 3L6 13H9.5L5 20H19L14.5 13H18L12 3Z" fill="#16A34A" />
        <circle cx="12" cy="3" r="1.8" fill="#FACC15" className="festive-spark-a" />
        <circle cx="10.5" cy="11" r="1" fill="#EF4444" className="festive-spark-b" />
        <circle cx="13.5" cy="16" r="1" fill="#FDE047" className="festive-spark-a" />
      </svg>
    );
  }

  if (themeKey === 'eid') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 shrink-0" aria-hidden="true">
        <path
          d="M15.5 3.5A8.5 8.5 0 1 0 20.5 16A7 7 0 1 1 15.5 3.5Z"
          fill="#EAB308"
          className="festive-diya-glow"
        />
        <circle cx="17.5" cy="7.5" r="1.3" fill="#FDE68A" className="festive-spark-a" />
      </svg>
    );
  }

  // new_year / custom / default sparkle burst
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        d="M12 2L13.7 8.3L20 10L13.7 11.7L12 18L10.3 11.7L4 10L10.3 8.3L12 2Z"
        fill="#EAB308"
        className="festive-spark-a"
      />
      <path
        d="M19 14L19.8 16.2L22 17L19.8 17.8L19 20L18.2 17.8L16 17L18.2 16.2L19 14Z"
        fill="#FDE68A"
        className="festive-spark-b"
      />
    </svg>
  );
}

export function FestiveBanner({
  campaign,
  placement,
}: {
  campaign: FestiveCampaign | null;
  placement: FestiveBannerPlacement;
}) {
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    if (!campaign) {
      setHidden(true);
      return;
    }
    setHidden(isDismissed(campaign));
  }, [campaign]);

  if (!campaign || !campaign.banner_enabled || campaign.banner_placement !== placement || hidden) {
    return null;
  }

  const title = (campaign.banner_headline || campaign.name || '').trim();
  if (!title) return null;

  const accent = campaign.accent_color || '#EAB308';
  const handleDismiss = () => {
    markDismissed(campaign);
    setHidden(true);
  };

  if (placement === 'hero_badge') {
    return (
      <div
        className="inline-flex max-w-full items-center gap-2 rounded-full border bg-card/90 px-3.5 py-1.5 text-xs font-semibold backdrop-blur-sm"
        style={{ borderColor: accent }}
      >
        <AnimatedFestiveIcon themeKey={campaign.theme_key} gifUrl={campaign.banner_image_url} />
        <span className="text-foreground">{title}</span>
        {campaign.is_dismissible ? (
          <button
            type="button"
            aria-label="Dismiss festive greeting"
            onClick={handleDismiss}
            className="rounded-full p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        ) : null}
      </div>
    );
  }

  // top_ribbon (default) & promo_card both render cleanly centered with animated festive icon/GIF
  return (
    <div
      role="region"
      aria-label={title}
      className="relative z-50 border-b border-border bg-card text-foreground"
      style={{ borderTopWidth: '2px', borderTopColor: accent }}
    >
      <div className="relative mx-auto flex max-w-[1360px] items-center justify-center gap-2.5 px-10 py-2 text-center md:px-14">
        <AnimatedFestiveIcon themeKey={campaign.theme_key} gifUrl={campaign.banner_image_url} />
        <span className="text-sm font-bold tracking-tight text-foreground">{title}</span>
        <AnimatedFestiveIcon themeKey={campaign.theme_key} gifUrl={campaign.banner_image_url} />

        {campaign.is_dismissible ? (
          <button
            type="button"
            aria-label="Dismiss festive banner"
            onClick={handleDismiss}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground md:right-6"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
