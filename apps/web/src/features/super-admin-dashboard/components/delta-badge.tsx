import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DeltaBadgeProps {
  value: number | null | undefined;
  className?: string;
}

/**
 * Displays period-over-period delta per RESPONSIBILITY-02 §7:
 * - `> 0`: green ↑ (+X.XX%)
 * - `< 0`: red ↓ (-X.XX%)
 * - `= 0`: gray (0%)
 * - `null`: "New" badge (previous period = 0)
 */
export function DeltaBadge({ value, className }: DeltaBadgeProps) {
  if (value === null || value === undefined) {
    return (
      <span
        className={cn(
          'inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary',
          className,
        )}
      >
        New
      </span>
    );
  }

  if (value === 0) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-0.5 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground',
          className,
        )}
      >
        <Minus className="h-3 w-3" />
        0%
      </span>
    );
  }

  const isPositive = value > 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
        isPositive ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive',
        className,
      )}
    >
      {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {isPositive ? '+' : ''}
      {value.toFixed(1)}%
    </span>
  );
}
