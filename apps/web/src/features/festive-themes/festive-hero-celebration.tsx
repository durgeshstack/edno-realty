'use client';

import * as React from 'react';
import type { FestiveCampaign } from './festive-themes.api';

const BOKEH_ORBS = [
  { left: '8%', size: 6, delay: '0s', duration: '9s', opacity: 0.42 },
  { left: '22%', size: 4, delay: '1.8s', duration: '11s', opacity: 0.36 },
  { left: '38%', size: 7, delay: '3.2s', duration: '10s', opacity: 0.3 },
  { left: '54%', size: 5, delay: '0.7s', duration: '12s', opacity: 0.34 },
  { left: '69%', size: 6, delay: '2.4s', duration: '9.5s', opacity: 0.4 },
  { left: '83%', size: 8, delay: '1.1s', duration: '10.5s', opacity: 0.32 },
  { left: '94%', size: 5, delay: '3.8s', duration: '11.5s', opacity: 0.38 },
];

const STAR_GLINTS = [
  { left: '12%', top: '16%', size: 11, delay: '0s', duration: '3.2s', color: '#FDE68A' },
  { left: '32%', top: '28%', size: 8, delay: '1.4s', duration: '3.8s', color: '#FFFFFF' },
  { left: '56%', top: '12%', size: 10, delay: '0.6s', duration: '3.5s', color: '#FDE68A' },
  { left: '74%', top: '22%', size: 13, delay: '2.1s', duration: '3.4s', color: '#FFFFFF' },
  { left: '88%', top: '34%', size: 9, delay: '1.0s', duration: '4.0s', color: '#FDE68A' },
  { left: '93%', top: '14%', size: 10, delay: '2.7s', duration: '3.6s', color: '#FFFFFF' },
];

/**
 * Refined, universal luxury celebration overlay for the hero section.
 * Uses subtle champagne-gold light glows, slow floating bokeh dots, and
 * gentle 4-point star glints that suit every festival without clutter.
 */
export function FestiveHeroCelebration({
  campaign,
}: {
  campaign?: FestiveCampaign | null;
}) {
  const themeKey = campaign?.theme_key;
  if (!themeKey || themeKey === 'none') return null;

  const accent = campaign?.accent_color || '#D4AF37';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[5] overflow-hidden select-none"
    >
      {/* Subtle warm ambient light wash in the upper hero corners */}
      <div
        className="absolute inset-0"
        style={{
          background:
            `radial-gradient(ellipse 46% 42% at 86% 14%, color-mix(in srgb, ${accent} 18%, transparent), transparent 72%), ` +
            'radial-gradient(ellipse 38% 36% at 14% 12%, rgba(212, 175, 55, 0.14), transparent 72%)',
        }}
      />

      {/* Slow rising champagne bokeh particles */}
      {BOKEH_ORBS.map((orb, idx) => (
        <span
          key={`orb-${idx}`}
          className="hero-ember-rise absolute -bottom-3 rounded-full blur-[1px]"
          style={{
            left: orb.left,
            width: `${orb.size}px`,
            height: `${orb.size}px`,
            backgroundColor: idx % 2 === 0 ? '#FDE68A' : accent,
            opacity: orb.opacity,
            boxShadow: `0 0 12px ${idx % 2 === 0 ? '#FDE68A' : accent}`,
            animationDelay: orb.delay,
            animationDuration: orb.duration,
          }}
        />
      ))}

      {/* Gentle 4-point star glints */}
      {STAR_GLINTS.map((star, idx) => (
        <svg
          key={`star-${idx}`}
          viewBox="0 0 24 24"
          fill="none"
          className="festive-spark-a absolute opacity-80"
          style={{
            left: star.left,
            top: star.top,
            width: `${star.size}px`,
            height: `${star.size}px`,
            animationDelay: star.delay,
            animationDuration: star.duration,
          }}
        >
          <path
            d="M12 2L13.5 8.5L20 10L13.5 11.5L12 18L10.5 11.5L4 10L10.5 8.5L12 2Z"
            fill={star.color}
          />
        </svg>
      ))}
    </div>
  );
}
