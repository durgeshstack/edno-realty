import * as React from 'react';
import { cn } from '@/lib/utils';

const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'rounded-2xl border border-border bg-card text-card-foreground shadow-card',
        className,
      )}
      {...props}
    />
  ),
);
Card.displayName = 'Card';

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col space-y-1 p-5 md:p-6', className)} {...props} />
  ),
);
CardHeader.displayName = 'CardHeader';

const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3
      ref={ref}
      className={cn('text-base font-semibold leading-snug tracking-tight', className)}
      {...props}
    />
  ),
);
CardTitle.displayName = 'CardTitle';

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
));
CardDescription.displayName = 'CardDescription';

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const cls = typeof className === 'string' ? className : '';
    const hasFullPadding = /(?:^|\s)p-(?:\d+|\[)/.test(cls);
    const hasTopOrVerticalPadding = /(?:^|\s)(?:pt|py)-(?:\d+|\[)/.test(cls);
    const basePadding = hasFullPadding
      ? undefined
      : hasTopOrVerticalPadding
        ? 'px-5 pb-5 md:px-6 md:pb-6'
        : 'p-5 pt-0 md:p-6 md:pt-0';

    return <div ref={ref} className={cn(basePadding, className)} {...props} />;
  },
);
CardContent.displayName = 'CardContent';

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('flex items-center border-t border-border p-5 md:p-6', className)}
      {...props}
    />
  ),
);
CardFooter.displayName = 'CardFooter';

/**
 * Nested bordered metric container with hairline vertical dividers between items.
 * Uses theme tokens only (no hardcoded colors).
 */
const MetricStrip = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'grid grid-cols-2 divide-y divide-border rounded-xl border border-border bg-card shadow-card-inner sm:grid-cols-4 sm:divide-x sm:divide-y-0',
        className,
      )}
      {...props}
    />
  ),
);
MetricStrip.displayName = 'MetricStrip';

interface MetricItemProps extends React.HTMLAttributes<HTMLDivElement> {
  label: string;
  value: React.ReactNode;
  meta?: React.ReactNode;
}

function MetricItem({ label, value, meta, className, ...props }: MetricItemProps) {
  return (
    <div className={cn('flex flex-col gap-1 px-4 py-3.5', className)} {...props}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-2xl font-bold tabular-nums tracking-tight text-foreground">
        {value}
      </span>
      {meta ? <span className="text-xs font-medium text-muted-foreground">{meta}</span> : null}
    </div>
  );
}

export {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  MetricStrip,
  MetricItem,
};
