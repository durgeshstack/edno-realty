'use client';

import * as React from 'react';
import type { FestiveCampaign, FestiveThemeKey } from './festive-themes.api';

export interface FestiveNavbarOverlayProps {
  campaign?: FestiveCampaign | null;
  themeKey?: FestiveThemeKey;
  headline?: string | null;
  accentColor?: string | null;
  showGreetingPill?: boolean;
}

const EDGE_SPARKS = [
  { left: '2%', top: '28%', size: 3.5, delay: '0s', duration: '3.4s' },
  { left: '5%', top: '64%', size: 2.5, delay: '1.1s', duration: '4.1s' },
  { left: '9%', top: '22%', size: 3, delay: '0.5s', duration: '3.8s' },
  { left: '91%', top: '24%', size: 3, delay: '0.8s', duration: '3.9s' },
  { left: '95%', top: '62%', size: 2.5, delay: '1.6s', duration: '4.2s' },
  { left: '98%', top: '30%', size: 3.5, delay: '0.3s', duration: '3.5s' },
];

const SNOW_DOTS = [
  { left: '3%', size: 2.5, delay: '0s', duration: '5.5s' },
  { left: '8%', size: 2, delay: '1.4s', duration: '6.2s' },
  { left: '14%', size: 3, delay: '0.8s', duration: '5.8s' },
  { left: '86%', size: 2.5, delay: '1.9s', duration: '6.1s' },
  { left: '92%', size: 3, delay: '1.1s', duration: '5.6s' },
  { left: '97%', size: 2, delay: '2.6s', duration: '6.3s' },
];

/**
 * Refined, luxury ambient festive overlay embedded inside the sticky <header>.
 * - Strictly pointer-events-none and z-0.
 * - Keeps ALL center nav text completely clear (zero overlapping text/particles).
 * - Uses crisp bottom accent sweeps and subtle outer-edge accents.
 */
export function FestiveNavbarOverlay({
  campaign,
  themeKey,
  accentColor,
}: FestiveNavbarOverlayProps) {
  const activeTheme = themeKey ?? campaign?.theme_key ?? 'none';
  if (!activeTheme || activeTheme === 'none') return null;

  const accent = accentColor ?? campaign?.accent_color ?? null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {/* DIWALI: subtle corner amber glow + edge sparks + warm gold bottom line */}
      {activeTheme === 'diwali' ? (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 18% 120% at 0% 50%, rgba(217, 119, 6, 0.14), transparent 70%), radial-gradient(ellipse 18% 120% at 100% 50%, rgba(245, 158, 11, 0.14), transparent 70%)',
            }}
          />
          {EDGE_SPARKS.map((s, idx) => (
            <span
              key={idx}
              className="festive-float-spark absolute rounded-full bg-amber-400/90 shadow-[0_0_6px_rgba(245,158,11,0.55)]"
              style={{
                left: s.left,
                top: s.top,
                width: `${s.size}px`,
                height: `${s.size}px`,
                animationDelay: s.delay,
                animationDuration: s.duration,
              }}
            />
          ))}
          <div
            className="festive-gold-sweep absolute right-0 bottom-0 left-0 h-[2px]"
          />
        </>
      ) : null}

      {/* HOLI: delicate outer-corner gulal color wisps */}
      {activeTheme === 'holi' ? (
        <>
          <div
            className="festive-holi-bloom absolute -top-8 -left-6 h-20 w-36 rounded-full blur-2xl"
            style={{ background: 'rgba(236, 72, 153, 0.18)' }}
          />
          <div
            className="festive-holi-bloom absolute -bottom-10 left-10 h-16 w-28 rounded-full blur-2xl"
            style={{ background: 'rgba(250, 204, 21, 0.16)', animationDelay: '0.8s' }}
          />
          <div
            className="festive-holi-bloom absolute -top-8 -right-6 h-20 w-36 rounded-full blur-2xl"
            style={{ background: 'rgba(20, 184, 166, 0.18)', animationDelay: '1.4s' }}
          />
          <div
            className="festive-holi-bloom absolute -bottom-10 right-10 h-16 w-28 rounded-full blur-2xl"
            style={{ background: 'rgba(249, 115, 22, 0.16)', animationDelay: '0.4s' }}
          />
        </>
      ) : null}

      {/* CHRISTMAS: soft outer-edge snow dots + evergreen/gold corner accents */}
      {activeTheme === 'christmas' ? (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 18% 120% at 0% 50%, rgba(16, 185, 129, 0.1), transparent 70%), radial-gradient(ellipse 18% 120% at 100% 50%, rgba(220, 38, 38, 0.08), transparent 70%)',
            }}
          />
          {SNOW_DOTS.map((d, idx) => (
            <span
              key={idx}
              className="festive-snow-fall absolute -top-2 rounded-full bg-slate-400/50 dark:bg-white/75"
              style={{
                left: d.left,
                width: `${d.size}px`,
                height: `${d.size}px`,
                animationDelay: d.delay,
                animationDuration: d.duration,
              }}
            />
          ))}
        </>
      ) : null}

      {/* NEW YEAR: crisp champagne-gold bottom shimmer line + subtle outer-edge sparkles */}
      {activeTheme === 'new_year' ? (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 16% 120% at 0% 50%, rgba(234, 179, 8, 0.1), transparent 70%), radial-gradient(ellipse 16% 120% at 100% 50%, rgba(234, 179, 8, 0.1), transparent 70%)',
            }}
          />
          {EDGE_SPARKS.map((c, idx) => (
            <span
              key={idx}
              className="festive-spark-a absolute rounded-full bg-amber-400/85 shadow-[0_0_6px_rgba(234,179,8,0.55)]"
              style={{
                left: c.left,
                top: c.top,
                width: `${c.size}px`,
                height: `${c.size}px`,
                animationDelay: c.delay,
                animationDuration: c.duration,
              }}
            />
          ))}
          <div className="festive-gold-sweep absolute right-0 bottom-0 left-0 h-[2px]" />
        </>
      ) : null}

      {/* REPUBLIC DAY / INDEPENDENCE DAY: thin animated 2px tricolor bottom border */}
      {activeTheme === 'republic_day' || activeTheme === 'independence_day' ? (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 16% 120% at 0% 50%, rgba(255, 153, 51, 0.11), transparent 70%), radial-gradient(ellipse 16% 120% at 100% 50%, rgba(19, 136, 8, 0.11), transparent 70%)',
            }}
          />
          <div className="festive-tricolor-sweep absolute right-0 bottom-0 left-0 h-[2px]" />
        </>
      ) : null}

      {/* EID: subtle emerald & champagne-gold corner glow + gold bottom line */}
      {activeTheme === 'eid' ? (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 18% 120% at 0% 50%, rgba(16, 185, 129, 0.12), transparent 70%), radial-gradient(ellipse 18% 120% at 100% 50%, rgba(234, 179, 8, 0.11), transparent 70%)',
            }}
          />
          <div className="festive-gold-sweep absolute right-0 bottom-0 left-0 h-[2px]" />
        </>
      ) : null}

      {/* CUSTOM: subtle corner glow + bottom line using admin accent hex */}
      {activeTheme === 'custom' && accent ? (
        <>
          <div
            className="absolute inset-0 opacity-15"
            style={{
              background: `radial-gradient(ellipse 18% 120% at 0% 50%, ${accent}, transparent 70%), radial-gradient(ellipse 18% 120% at 100% 50%, ${accent}, transparent 70%)`,
            }}
          />
          <div
            className="absolute right-0 bottom-0 left-0 h-[2px]"
            style={{ backgroundColor: accent }}
          />
        </>
      ) : null}
    </div>
  );
}
