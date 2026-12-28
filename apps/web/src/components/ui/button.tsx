'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded text-sm font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'border border-transparent bg-primary text-primary-foreground hover:opacity-90',
        glass:
          'border border-border bg-card/80 text-foreground backdrop-blur-md hover:bg-surface-high/60',
        destructive:
          'border border-transparent bg-destructive text-destructive-foreground hover:opacity-90',
        outline:
          'border border-border bg-card text-foreground hover:bg-surface-low hover:text-foreground',
        secondary:
          'border border-border bg-surface-low text-foreground hover:bg-surface-high/70',
        ghost: 'text-muted-foreground hover:bg-surface-low hover:text-foreground',
        link: 'text-brand underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded px-3 text-xs',
        lg: 'h-10 rounded px-6 text-sm',
        pill: 'h-9 rounded-full px-5 text-sm',
        icon: 'h-9 w-9 rounded',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Kept for backwards compatibility; no-op in flat high-precision theme. */
  disableRipple?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, disableRipple: _disableRipple, children, ...props }, ref) => {
    void _disableRipple;
    if (asChild) {
      return (
        <Slot className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
          {children}
        </Slot>
      );
    }

    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      >
        {children}
      </button>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
