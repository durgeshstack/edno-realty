'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'tactile-glass-sheen inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:translate-y-[1px] active:scale-[0.97]',
  {
    variants: {
      variant: {
        default:
          'border border-primary/80 bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.24),inset_0_-1px_0_rgb(0_0_0/0.18),0_2px_6px_-1px_rgb(0_0_0/0.18),0_8px_18px_-8px_rgb(0_0_0/0.28)] hover:brightness-105 active:shadow-[inset_0_1px_2px_rgb(0_0_0/0.28),0_1px_2px_rgb(0_0_0/0.16)]',
        glass:
          'border border-border/80 bg-background/70 text-foreground backdrop-blur-md shadow-[inset_0_1px_0_rgb(255_255_255/0.65),inset_0_-1px_0_rgb(0_0_0/0.06),0_2px_6px_-2px_rgb(0_0_0/0.08),0_8px_20px_-10px_rgb(0_0_0/0.12)] hover:bg-background/85 dark:border-white/15 dark:bg-white/10 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.22),inset_0_-1px_0_rgb(0_0_0/0.35),0_4px_12px_-4px_rgb(0_0_0/0.45)] dark:hover:bg-white/15 active:shadow-[inset_0_1px_3px_rgb(0_0_0/0.15)]',
        destructive:
          'border border-destructive/80 bg-destructive text-destructive-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.22),inset_0_-1px_0_rgb(0_0_0/0.2),0_2px_6px_-1px_rgb(0_0_0/0.16)] hover:brightness-105 active:shadow-[inset_0_1px_2px_rgb(0_0_0/0.28)]',
        outline:
          'border border-border bg-background/80 text-foreground backdrop-blur-sm shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_1px_3px_rgb(0_0_0/0.05)] hover:bg-accent/70 hover:text-accent-foreground dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_3px_rgb(0_0_0/0.3)] active:shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)]',
        secondary:
          'border border-border/60 bg-secondary/90 text-secondary-foreground backdrop-blur-sm shadow-[inset_0_1px_0_rgb(255_255_255/0.45),0_1px_3px_rgb(0_0_0/0.04)] hover:bg-secondary dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.1)] active:shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)]',
        ghost: 'before:hidden hover:bg-accent/80 hover:text-accent-foreground active:bg-accent',
        link: 'before:hidden text-primary underline-offset-4 hover:underline active:translate-y-0 active:scale-100',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-lg px-3 text-xs',
        lg: 'h-10 rounded-xl px-6 text-base',
        pill: 'h-9 rounded-full px-5 text-sm',
        icon: 'h-9 w-9 rounded-xl',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

interface RippleItem {
  id: number;
  x: number;
  y: number;
  size: number;
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Disable the optical click ripple animation if needed. */
  disableRipple?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      disableRipple = false,
      onPointerDown,
      children,
      ...props
    },
    ref,
  ) => {
    const [ripples, setRipples] = React.useState<RippleItem[]>([]);
    const nextIdRef = React.useRef(0);

    const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!disableRipple && variant !== 'link' && !props.disabled) {
        const rect = e.currentTarget.getBoundingClientRect();
        const rippleSize = Math.max(rect.width, rect.height) * 0.9;
        const id = ++nextIdRef.current;
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        setRipples((prev) => [...prev, { id, x, y, size: rippleSize }]);
        window.setTimeout(() => {
          setRipples((prev) => prev.filter((r) => r.id !== id));
        }, 560);
      }
      onPointerDown?.(e);
    };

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
        onPointerDown={handlePointerDown}
        {...props}
      >
        {children}
        {ripples.map((ripple) => (
          <span
            key={ripple.id}
            aria-hidden="true"
            className="tactile-btn-ripple"
            style={{
              left: ripple.x,
              top: ripple.y,
              width: ripple.size,
              height: ripple.size,
            }}
          />
        ))}
      </button>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
