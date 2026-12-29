'use client';

import * as React from 'react';
import { EdnoLogo } from '@/components/common/edno-logo';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { FestiveLogoVariant } from './festive-themes.api';

export interface FestiveLogoProps {
  variant?: FestiveLogoVariant;
  customLogoUrl?: string | null;
  className?: string;
}

/**
 * Wraps the standard <EdnoLogo /> with lightweight, accessible SVG festive
 * decorators (respects prefers-reduced-motion) or a custom uploaded/AI image.
 */
export function FestiveLogo({
  variant = 'default',
  customLogoUrl,
  className,
}: FestiveLogoProps) {
  if (variant === 'custom_image' && customLogoUrl) {
    return (
      <img
        src={resolveMediaUrl(customLogoUrl)}
        alt="EDNO Realty"
        className={cn('h-7 w-auto object-contain', className)}
      />
    );
  }

  return (
    <span className="relative inline-flex items-center">
      <EdnoLogo variant="horizontal" className={className} />

      {variant === 'diwali_deepak' ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 -right-4 flex h-5 w-5 items-center justify-center"
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 overflow-visible">
            {/* Warm ambient glow */}
            <circle
              cx="12"
              cy="8"
              r="5.5"
              fill="#F59E0B"
              className="festive-diya-glow opacity-30"
            />
            {/* Gold spark particles */}
            <circle cx="8" cy="3" r="1" fill="#FDE68A" className="festive-spark-a" />
            <circle cx="16.5" cy="4.5" r="0.9" fill="#FCD34D" className="festive-spark-b" />
            {/* Flame */}
            <path
              d="M12 3.2C13.8 6 14.5 7.7 14.5 9.2C14.5 10.6 13.4 11.7 12 11.7C10.6 11.7 9.5 10.6 9.5 9.2C9.5 7.7 10.2 6 12 3.2Z"
              fill="#F59E0B"
              className="festive-diya-flame origin-bottom"
            />
            <path
              d="M12 6.2C12.9 7.6 13.2 8.5 13.2 9.3C13.2 10 12.7 10.6 12 10.6C11.3 10.6 10.8 10 10.8 9.3C10.8 8.5 11.1 7.6 12 6.2Z"
              fill="#FEF3C7"
            />
            {/* Terracotta bowl */}
            <path
              d="M4.5 13.5H19.5C18.8 17.3 15.8 19.5 12 19.5C8.2 19.5 5.2 17.3 4.5 13.5Z"
              fill="#B45309"
              stroke="#78350F"
              strokeWidth="0.9"
            />
            <ellipse cx="12" cy="13.5" rx="7.5" ry="1.8" fill="#D97706" />
          </svg>
        </span>
      ) : null}

      {variant === 'holi_colors' ? (
        <span aria-hidden="true" className="pointer-events-none absolute -inset-1.5 overflow-visible">
          <svg viewBox="0 0 120 40" fill="none" className="h-full w-full overflow-visible">
            <circle cx="8" cy="6" r="5" fill="#EC4899" className="festive-holi-bloom opacity-65" />
            <circle cx="15" cy="12" r="2.8" fill="#FACC15" opacity="0.8" />
            <circle cx="110" cy="7" r="4.5" fill="#14B8A6" className="festive-holi-bloom opacity-65" />
            <circle cx="102" cy="34" r="3.6" fill="#F97316" opacity="0.7" />
            <circle cx="2" cy="30" r="3" fill="#A855F7" opacity="0.6" />
            <circle cx="115" cy="26" r="2.5" fill="#EC4899" opacity="0.75" />
          </svg>
        </span>
      ) : null}

      {variant === 'tricolor' ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 left-0 right-0 flex h-[3px] overflow-hidden rounded-full"
        >
          <span className="h-full flex-1 bg-[#FF9933]" />
          <span className="h-full flex-1 bg-[#FFFFFF]" />
          <span className="h-full flex-1 bg-[#138808]" />
        </span>
      ) : null}

      {variant === 'christmas' ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 -left-2 h-5 w-5 -rotate-12"
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-full w-full">
            <path d="M3 16L13 4L20 14L3 16Z" fill="#DC2626" />
            <circle cx="14" cy="4.5" r="2.2" fill="#FFFFFF" />
            <rect x="2.5" y="14.5" width="18" height="3.2" rx="1.6" fill="#FFFFFF" />
          </svg>
        </span>
      ) : null}

      {variant === 'new_year' ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 -right-3 flex h-5 w-5 items-center justify-center"
        >
          <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
            <path
              d="M12 2L13.7 8.3L20 10L13.7 11.7L12 18L10.3 11.7L4 10L10.3 8.3L12 2Z"
              fill="#F59E0B"
              className="festive-spark-a"
            />
            <path
              d="M19 14L19.8 16.2L22 17L19.8 17.8L19 20L18.2 17.8L16 17L18.2 16.2L19 14Z"
              fill="#FDE68A"
              className="festive-spark-b"
            />
          </svg>
        </span>
      ) : null}
    </span>
  );
}
