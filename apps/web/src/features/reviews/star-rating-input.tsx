'use client';

import * as React from 'react';
import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';

export function StarRatingDisplay({
  value,
  size = 'sm',
  className,
}: {
  value: number;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  const iconCls = size === 'xs' ? 'h-3 w-3' : size === 'md' ? 'h-4.5 w-4.5' : 'h-3.5 w-3.5';
  const rounded = Math.round(value);
  return (
    <span
      className={cn('inline-flex items-center gap-0.5', className)}
      aria-label={`${value.toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={cn(
            iconCls,
            star <= rounded
              ? 'fill-amber-400 text-amber-400'
              : 'fill-transparent text-muted-foreground/35',
          )}
        />
      ))}
    </span>
  );
}

export function StarRatingInput({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  value: number;
  onChange: (next: number) => void;
}) {
  const [hover, setHover] = React.useState(0);
  const active = hover || value;

  return (
    <div className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-surface-low/60 px-4 py-3 sm:flex-row sm:items-center">
      <div>
        <p className="text-sm font-semibold text-foreground">{label} *</p>
        {description ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            aria-label={`Rate ${label} ${star} star${star === 1 ? '' : 's'}`}
            onMouseEnter={() => setHover(star)}
            onClick={() => onChange(star)}
            className="rounded p-1 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <Star
              className={cn(
                'h-6 w-6 transition-colors',
                star <= active
                  ? 'fill-amber-400 text-amber-400'
                  : 'fill-transparent text-muted-foreground/40',
              )}
            />
          </button>
        ))}
        <span className="ml-2 w-8 text-right font-mono text-xs font-bold tabular-nums text-foreground">
          {value > 0 ? `${value}/5` : '—'}
        </span>
      </div>
    </div>
  );
}
