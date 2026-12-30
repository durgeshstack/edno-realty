'use client';

import * as React from 'react';
import { EdnoLogo } from '@/components/common/edno-logo';
import { resolveMediaUrl } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import type { FestiveLogoVariant, FestiveThemeKey } from './festive-themes.api';

export interface FestiveLogoProps {
  variant?: FestiveLogoVariant;
  themeKey?: FestiveThemeKey;
  title?: string | null;
  customLogoUrl?: string | null;
  className?: string;
}

const EDNO_WORDMARK_PATH =
  'M686.500,209.046C652.582,201.871 628.009,183.985 613.621,156.000C605.275,139.765 602.000,125.669 602.000,105.979C602.000,76.469 612.429,50.567 632.217,30.934C664.596,-1.192 719.375,-9.328 761.500,11.732C786.898,24.429 804.722,45.349 813.293,72.524C817.061,84.468 818.319,95.247 817.765,110.824C816.875,135.797 809.484,155.632 794.221,174.000C780.819,190.128 762.855,201.451 740.965,207.568C732.704,209.877 729.211,210.260 713.500,210.582C698.611,210.886 693.944,210.621 686.500,209.046Z M723.485,158.462C740.598,154.004 754.517,138.979 759.114,120.000C760.897,112.638 760.609,98.006 758.524,90.000C753.315,69.995 739.054,56.532 718.672,52.376C708.418,50.286 698.486,51.609 688.500,56.397C675.373,62.691 667.193,72.413 662.397,87.422C659.372,96.887 658.713,111.931 660.925,121.000C665.459,139.585 677.254,152.454 694.945,158.115C701.973,160.364 715.548,160.529 723.485,158.462Z M388.038,128.765L388.077,53.500 392.288,58.171C397.309,63.740 426.899,95.579 439.261,108.715L448.021,118.024 447.761,160.762L447.500,203.500 417.750,203.765L388.000,204.030 388.038,128.765Z M524.895,190.267C457.847,115.580 413.254,66.526 397.725,50.376L387.949,40.211 388.225,23.855L388.500,7.500 414.763,7.233L441.026,6.967 445.907,12.233C451.246,17.995 466.453,35.532 504.000,79.231L528.500,107.744 529.000,57.622L529.500,7.500 557.727,7.234L585.954,6.969 586.502,9.234C586.803,10.481 586.926,54.700 586.775,107.500L586.500,203.500 561.877,203.767L537.254,204.034 524.895,190.267Z M0.000,106.500L0.000,10.000 80.000,10.000L160.000,10.000 160.000,33.000L160.000,56.000 108.000,56.000L56.000,56.000 56.000,69.989L56.000,83.979 99.750,84.239L143.500,84.500 143.770,106.250L144.039,128.000 100.020,128.000L56.000,128.000 56.000,142.000L56.000,156.000 109.500,156.000L163.000,156.000 163.000,179.500L163.000,203.000 81.500,203.000L0.000,203.000 0.000,106.500Z M182.667,202.333C181.706,201.373 181.842,10.216 182.804,9.621C183.245,9.348 206.758,9.006 235.054,8.860C284.985,8.604 286.802,8.661 296.750,10.817C325.759,17.103 346.464,30.471 359.396,51.265C369.444,67.421 373.407,82.575 373.447,105.000C373.477,121.506 371.813,131.252 366.589,145.176C362.267,156.696 357.927,163.722 349.595,172.689C334.114,189.350 313.841,199.160 289.000,202.009C279.545,203.093 183.719,203.386 182.667,202.333Z M278.109,154.979C295.793,151.626 308.666,138.740 313.053,120.000C315.853,108.037 313.980,89.831 308.855,79.214C305.952,73.199 298.076,64.903 292.264,61.740C283.558,57.002 277.367,56.000 256.790,56.000L238.000,56.000 238.000,106.000L238.000,156.000 255.364,156.000C264.913,156.000 275.149,155.541 278.109,154.979Z';

const CONFETTI_X = [520, 650, 790, 930, 1060, 1190, 1270];

function getThemeDotColors(themeKey: FestiveThemeKey | undefined): string[] {
  switch (themeKey) {
    case 'diwali':
      return ['#F59E0B', '#FCD34D', '#EA580C', '#C89B3C'];
    case 'holi':
      return ['#EC4899', '#14B8A6', '#FACC15', '#F97316'];
    case 'republic_day':
    case 'independence_day':
      return ['#FF9933', '#94A3B8', '#138808', '#FF9933'];
    case 'christmas':
      return ['#DC2626', '#16A34A', '#C89B3C', '#DC2626'];
    case 'eid':
      return ['#10B981', '#C89B3C', '#34D399', '#FBBF24'];
    case 'new_year':
    default:
      return ['#C89B3C', '#102F4D', '#E2766D', '#5BBA97'];
  }
}

/**
 * Theme-aware animated EDNO logo that smoothly alternates between the
 * EDNO wordmark and the active festival title (use `|` for a second line).
 */
export function FestiveLogo({
  variant = 'default',
  themeKey,
  title,
  customLogoUrl,
  className,
}: FestiveLogoProps) {
  const clipId = React.useId();

  if (variant === 'custom_image' && customLogoUrl) {
    return (
      <span className={cn('relative inline-flex shrink-0 items-center', className)}>
        <img
          src={resolveMediaUrl(customLogoUrl)}
          alt="EDNO Realty"
          className="h-full w-auto object-contain"
        />
        <span
          aria-hidden="true"
          className="ml-0.5 inline-flex h-[13px] w-[13px] shrink-0 self-start items-center justify-center rounded-full border border-[#0F2C4C]/85 text-[6px] font-extrabold leading-none tracking-tighter text-[#0F2C4C] dark:border-white/85 dark:text-white"
        >
          TM
        </span>
      </span>
    );
  }

  const trimmedTitle = title?.trim() ?? '';
  const isFestiveActive =
    Boolean(trimmedTitle) &&
    ((themeKey && themeKey !== 'none') || (variant && variant !== 'default'));

  if (!isFestiveActive) {
    return <EdnoLogo variant="horizontal" className={className} />;
  }

  const explicitLines = trimmedTitle
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 2);

  // Auto-wrap long single-line titles into 2 bold stacked lines (e.g. "Happy New Year 2027" -> ["Happy New Year", "2027"])
  let lines = explicitLines;
  if (explicitLines.length === 1 && explicitLines[0]!.length > 13) {
    const words = explicitLines[0]!.split(/\s+/);
    if (words.length >= 2) {
      const lastWord = words[words.length - 1]!;
      if (/^\d{4}$/.test(lastWord) && words.length >= 2) {
        lines = [words.slice(0, -1).join(' '), lastWord];
      } else {
        const mid = Math.ceil(words.length / 2);
        lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
      }
    }
  }

  const two = lines.length === 2;
  const MAX = 840;
  const dotColors = getThemeDotColors(themeKey);

  return (
    <span className={cn('relative inline-flex shrink-0 items-center h-11 w-auto', className)}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1318 440"
        role="img"
        aria-label={`EDNO Realty - ${lines.join(' ')}`}
        className="h-full w-auto overflow-visible"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="400" width="918" height="440" />
          </clipPath>
        </defs>

        {/* EDNO Symbol Mark (theme-aware: Navy+Gold in light, White+Gold in dark) */}
        <g transform="translate(60 60)">
          <path
            fill="#C89B3C"
            d="M12 0H308L224 84H96Z M12 320H308L224 236H96Z M104 104H216V216H104Z"
          />
          <path
            className="fill-[#0F2C4C] dark:fill-white"
            d="M0 12V308L84 224V96Z M320 12V308L236 224V96Z"
          />
        </g>

        {/* Clipped vertical swap: EDNO wordmark <-> Dynamic festival title */}
        <g clipPath={`url(#${clipId})`}>
          <g className="edno-logo-swap-a">
            <g transform="translate(440 114.5)">
              <path
                className="fill-[#0F2C4C] dark:fill-white"
                fillRule="evenodd"
                d={EDNO_WORDMARK_PATH}
              />
            </g>
          </g>

          <g className="edno-logo-swap-b">
            {lines.map((line, i) => {
              const base = two ? (i === 0 ? 112 : 148) : 170;
              const size = Math.min(base, Math.floor(MAX / (Math.max(line.length, 1) * 0.52)));
              const y = two ? (i ? 342 : 192) : 220 + size * 0.35;
              const needsFit = line.length * size * 0.54 > MAX * 0.94;
              return (
                <text
                  key={`${i}-${line}`}
                  x="440"
                  y={y}
                  fontSize={size}
                  fontWeight={800}
                  style={{ fontFamily: 'Montserrat, Poppins, "Segoe UI", Arial, sans-serif' }}
                  className={i ? 'fill-[#C89B3C]' : 'fill-[#0F2C4C] dark:fill-white'}
                  {...(needsFit
                    ? { textLength: MAX, lengthAdjust: 'spacingAndGlyphs' }
                    : {})}
                >
                  {line}
                </text>
              );
            })}

            {CONFETTI_X.map((x, i) => (
              <circle
                key={x}
                className="edno-logo-confetti"
                cx={x}
                cy={i % 2 ? 390 : 50}
                r="9"
                fill={dotColors[i % dotColors.length]}
                style={{ animationDelay: `-${((i * 0.37) % 1.6).toFixed(2)}s` }}
              />
            ))}
          </g>
        </g>
      </svg>

      {/* Circular TM mark matched to logo color */}
      <span
        aria-hidden="true"
        className="ml-0.5 inline-flex h-[13px] w-[13px] shrink-0 self-start items-center justify-center rounded-full border border-[#0F2C4C]/85 text-[6px] font-extrabold leading-none tracking-tighter text-[#0F2C4C] dark:border-white/85 dark:text-white"
      >
        TM
      </span>
    </span>
  );
}
