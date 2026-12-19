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

  const defaultSize = variant === 'symbol' ? 'h-8 w-8' : 'h-8 w-auto';

  return (
    <span className={cn('inline-flex shrink-0 items-center', className)}>
      <img
        src={lightSrc}
        alt={alt}
        className={cn(defaultSize, 'object-contain dark:hidden')}
      />
      <img
        src={darkSrc}
        alt={alt}
        className={cn(defaultSize, 'hidden object-contain dark:block')}
      />
    </span>
  );
}
