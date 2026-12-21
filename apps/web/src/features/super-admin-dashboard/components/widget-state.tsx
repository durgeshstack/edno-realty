import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { getDashboardErrorMessage, isUnauthorizedError } from '../hooks/use-super-admin-dashboard';

export function DashboardCardSkeleton({
  className,
  heightClass = 'min-h-[220px]',
}: {
  className?: string;
  heightClass?: string;
}) {
  return (
    <Card
      aria-label="Loading widget"
      className={cn('animate-pulse p-5', heightClass, className)}
    >
      <div className="mb-4 flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-muted" />
        <div className="space-y-2">
          <div className="h-4 w-36 rounded bg-muted" />
          <div className="h-3 w-48 rounded bg-muted/70" />
        </div>
      </div>
      <div className="space-y-3 pt-2">
        <div className="h-8 w-1/3 rounded bg-muted" />
        <div className="h-4 w-full rounded bg-muted/70" />
        <div className="h-4 w-5/6 rounded bg-muted/60" />
        <div className="h-4 w-2/3 rounded bg-muted/50" />
      </div>
    </Card>
  );
}

export function KpiStripSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading KPI cards"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
    >
      {Array.from({ length: 5 }).map((_, idx) => (
        <Card key={idx} className="animate-pulse p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <div className="h-3 w-24 rounded bg-muted" />
              <div className="h-8 w-16 rounded bg-muted" />
            </div>
            <div className="h-10 w-10 rounded-xl bg-muted" />
          </div>
          <div className="mt-4 h-3 w-28 rounded bg-muted/70" />
        </Card>
      ))}
    </div>
  );
}

export function DashboardWidgetError({
  title,
  error,
  onRetry,
  className,
}: {
  title: string;
  error: unknown;
  onRetry: () => void;
  className?: string;
}) {
  const unauthorized = isUnauthorizedError(error);
  return (
    <Card
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 border-destructive/30 bg-destructive/5 p-6 text-center',
        className,
      )}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-foreground">{title} unavailable</p>
        <p className="max-w-md text-xs text-muted-foreground">{getDashboardErrorMessage(error)}</p>
      </div>
      {unauthorized ? (
        <Button asChild size="sm" variant="default">
          <Link href="/login">Sign in</Link>
        </Button>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={onRetry} className="gap-1.5">
          <RotateCcw className="h-3.5 w-3.5" />
          Retry
        </Button>
      )}
    </Card>
  );
}
