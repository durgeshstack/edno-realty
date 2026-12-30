import * as React from 'react';
import { cn } from '@/lib/utils';

export type EdnoLoaderSize = 'sm' | 'md' | 'lg';

const RING_SIZE: Record<EdnoLoaderSize, string> = {
  sm: 'h-12 w-12 border-[4px]',
  md: 'h-20 w-20 border-[6px]',
  lg: 'h-28 w-28 border-[8px]',
};

const LOGO_SIZE: Record<EdnoLoaderSize, string> = {
  sm: 'h-4 w-4',
  md: 'h-7 w-7',
  lg: 'h-9 w-9',
};

export interface EdnoLoaderProps {
  size?: EdnoLoaderSize;
  label?: string;
  className?: string;
}

/**
 * Reusable EDNO branded spinning ring + pinging symbol loader.
 * Theme-aware for both light and dark modes; respects prefers-reduced-motion.
 */
export function EdnoLoader({
  size = 'md',
  label,
  className,
}: EdnoLoaderProps) {
  return (
    <div
      className={cn('edno-loader', className)}
      role="status"
      aria-live="polite"
      aria-label={label || 'Loading'}
    >
      <div className={cn('edno-loader__ring', RING_SIZE[size])}>
        <svg
          className={cn('edno-loader__logo', LOGO_SIZE[size])}
          viewBox="0 0 320 320"
          aria-hidden="true"
        >
          <path
            fill="#C89B3C"
            d="M12 0H308L224 84H96Z M12 320H308L224 236H96Z M104 104H216V216H104Z"
          />
          <path
            className="fill-[#102F4D] dark:fill-white"
            d="M0 12V308L84 224V96Z M320 12V308L236 224V96Z"
          />
        </svg>
      </div>
      {label ? (
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
      ) : null}
    </div>
  );
}
