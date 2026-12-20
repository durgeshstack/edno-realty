import { Filter } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { formatNumber } from '../data/mock-dashboard-data';
import type { LeadFunnelPayload } from '../types';
import { DeltaBadge } from './delta-badge';

interface LeadFunnelCardProps {
  funnel: LeadFunnelPayload;
  className?: string;
}

const STAGE_OPACITIES = [
  'bg-primary',
  'bg-primary/85',
  'bg-primary/70',
  'bg-primary/55',
  'bg-success',
  'bg-success/85',
];

export function LeadFunnelCard({ funnel, className }: LeadFunnelCardProps) {
  const { stages, conversion, delta_percent: deltas } = funnel;

  const displayStages = [
    { id: 'total_leads', label: 'Total Leads', count: stages.total_leads, delta: deltas.total_leads },
    { id: 'assigned', label: 'Assigned', count: stages.assigned, delta: deltas.assigned },
    { id: 'interested', label: 'Interested', count: stages.interested, delta: deltas.interested },
    { id: 'site_visit', label: 'Site Visit', count: stages.site_visit, delta: deltas.site_visit },
    { id: 'booking', label: 'Booking', count: stages.booking, delta: deltas.booking },
    { id: 'verified', label: 'Verified', count: stages.verified, delta: deltas.verified },
  ].map((stage) => ({
    ...stage,
    shareOfTotal: stages.total_leads > 0 ? (stage.count / stages.total_leads) * 100 : 0,
  }));

  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
            <Filter className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>Lead Funnel</CardTitle>
            <CardDescription>Lead → Booking → Verified conversion flow</CardDescription>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-1 text-[11px] font-semibold text-success">
            Lead → Booking
            <span className="tabular-nums">{conversion.lead_to_booking_percent.toFixed(2)}%</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-[11px] font-semibold text-foreground">
            Lead → Verified
            <span className="tabular-nums">{conversion.lead_to_verified_percent.toFixed(2)}%</span>
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-[11px] font-semibold text-foreground">
            Assigned → Booking
            <span className="tabular-nums">
              {conversion.assigned_to_booking_percent.toFixed(2)}%
            </span>
          </span>
        </div>
      </CardHeader>

      <CardContent className="flex-1 pt-5 md:pt-6">
        {stages.total_leads === 0 ? (
          <div className="rounded-xl border border-border bg-muted/20 py-10 text-center">
            <p className="text-sm font-semibold text-foreground">No leads yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Onboard builders/partners to start capturing leads.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {displayStages.map((stage, index) => {
              const widthPercent = Math.max(stage.shareOfTotal, 6);
              return (
                <div
                  key={stage.id}
                  className="grid grid-cols-[96px_1fr_auto] items-center gap-3 text-xs sm:grid-cols-[110px_1fr_auto]"
                >
                  <span className="truncate font-medium text-foreground">{stage.label}</span>
                  <div className="h-6 w-full overflow-hidden rounded-lg bg-muted">
                    <div
                      className={cn(
                        'flex h-full items-center justify-end rounded-lg px-2 text-[11px] font-semibold text-primary-foreground transition-all duration-500',
                        STAGE_OPACITIES[index] ?? 'bg-primary',
                      )}
                      style={{ width: `${widthPercent}%` }}
                      role="progressbar"
                      aria-valuenow={stage.count}
                      aria-valuemin={0}
                      aria-valuemax={stages.total_leads}
                      aria-label={`${stage.label}: ${formatNumber(stage.count)}`}
                    >
                      {widthPercent >= 24 ? (
                        <span className="tabular-nums">{formatNumber(stage.count)}</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <span className="min-w-[44px] text-right font-semibold tabular-nums text-foreground">
                      {formatNumber(stage.count)}
                    </span>
                    <DeltaBadge value={stage.delta} className="min-w-[60px] justify-center" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
