import * as React from 'react';
import { cn } from '@/lib/utils';

export interface EdnoLogoProps {
  /** Use 'horizontal' for headers/navbars and 'symbol' for collapsed sidebars or icon tiles. */
  variant?: 'horizontal' | 'symbol';
  /** Height in Tailwind classes (e.g. 'h-8', 'h-7'). Width scales proportionally. */
  className?: string;
  alt?: string;
}

/**
 * Reusable EDNO Realty logo component that automatically switches between
 * light-mode and dark-mode transparent SVGs with zero hydration flicker.
 */
export function EdnoLogo({
  variant = 'horizontal',
  className,
  alt = 'EDNO Realty',
}: EdnoLogoProps) {
  const lightSrc =
    variant === 'symbol'
      ? '/images/logo/edno-symbol-colour-transparent.svg'
      : '/images/logo/edno-horizontal-colour-transparent.svg';
  const darkSrc =
    variant === 'symbol'
      ? '/images/logo/edno-symbol-white-transparent.svg'
      : '/images/logo/edno-horizontal-white-transparent.svg';

  const defaultSize = variant === 'symbol' ? 'h-10 w-10' : 'h-10 w-auto';
  const imgSize = variant === 'symbol' ? 'h-full w-full' : 'h-full w-auto';

  return (
    <span className={cn('relative inline-flex shrink-0 items-center', defaultSize, className)}>
      <img
        src={lightSrc}
        alt={alt}
        className={cn(imgSize, 'object-contain dark:hidden')}
      />
      <img
        src={darkSrc}
        alt={alt}
        className={cn(imgSize, 'hidden object-contain dark:block')}
      />
      {variant === 'horizontal' ? (
        <span
          aria-hidden="true"
          className="ml-0.5 inline-flex h-[13px] w-[13px] shrink-0 self-start items-center justify-center rounded-full border border-[#0F2C4C]/85 text-[6px] font-extrabold leading-none tracking-tighter text-[#0F2C4C] dark:border-white/85 dark:text-white"
        >
          TM
        </span>
      ) : null}
    </span>
  );
}
