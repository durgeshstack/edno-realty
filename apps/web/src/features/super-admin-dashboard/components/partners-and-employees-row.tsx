'use client';

import * as React from 'react';
import Link from 'next/link';
import { Award, Handshake } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { encodeRouteId } from '@/lib/url-id';
import { formatCompactINR, formatNumber } from '../data/mock-dashboard-data';
import type { EmployeePerformanceItem, TopPartnerItem } from '../types';
import { ExportMenu, type ExportFormat, type ExportScope } from './export-menu';

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

interface TopPartnersCardProps {
  partners: TopPartnerItem[];
  onExport: (scope: ExportScope, format: ExportFormat) => void;
}

export function TopPartnersCard({ partners, onExport }: TopPartnersCardProps) {
  const [partnerLimit, setPartnerLimit] = React.useState<5 | 10>(10);

  const visiblePartners = React.useMemo(
    () => partners.slice(0, partnerLimit),
    [partners, partnerLimit],
  );

  const maxBookings = React.useMemo(
    () => Math.max(...visiblePartners.map((p) => p.bookings), 1),
    [visiblePartners],
  );

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
            <Handshake className="h-5 w-5" />
          </span>
          <div>
            <CardTitle>Top Partners</CardTitle>
            <CardDescription>Top {partnerLimit} ranked by bookings & commission</CardDescription>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex w-fit items-center gap-1 rounded-full border border-border bg-muted/40 p-1">
            <Button
              type="button"
              size="sm"
              variant={partnerLimit === 5 ? 'default' : 'ghost'}
              onClick={() => setPartnerLimit(5)}
              className="h-7 rounded-full px-3 text-xs"
            >
              Top 5
            </Button>
            <Button
              type="button"
              size="sm"
              variant={partnerLimit === 10 ? 'default' : 'ghost'}
              onClick={() => setPartnerLimit(10)}
              className="h-7 rounded-full px-3 text-xs"
            >
              Top 10
            </Button>
          </div>
          <ExportMenu compact scope="top-partners" onExport={onExport} />
        </div>
      </CardHeader>

      <CardContent className="flex-1 space-y-3 pt-5 md:pt-6">
        {visiblePartners.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No partner activity yet</p>
        ) : (
          visiblePartners.map((partner, index) => {
            const widthPct = Math.max(8, Math.round((partner.bookings / maxBookings) * 100));
            return (
              <Link
                key={partner.id}
                href={`/super-admin/partners/${encodeRouteId(Number(partner.id))}`}
                className="-mx-1.5 block space-y-1.5 rounded-lg p-1.5 transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold tabular-nums text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="truncate font-medium text-foreground">{partner.name}</span>
                    <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                      · {partner.city}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                    <span className="font-semibold text-foreground">
                      {partner.bookings} bookings
                    </span>
                    <span className="hidden text-muted-foreground sm:inline">
                      {formatCompactINR(partner.commission)}
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-500',
                      index === 0 ? 'bg-success' : index < 3 ? 'bg-primary' : 'bg-primary/65',
                    )}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </Link>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}

interface EmployeePerformanceCardProps {
  employees: EmployeePerformanceItem[];
}

export function EmployeePerformanceCard({ employees }: EmployeePerformanceCardProps) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center gap-3 space-y-0 border-b border-border pb-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground">
          <Award className="h-5 w-5" />
        </span>
        <div>
          <CardTitle>Employee Performance</CardTitle>
          <CardDescription>Top performers this month by role-specific KPIs</CardDescription>
        </div>
      </CardHeader>

      <CardContent className="flex-1 divide-y divide-border pt-2 md:pt-2">
        {employees.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No employee activity yet</p>
        ) : (
          employees.map((employee, index) => {
            const isCallCenter =
              employee.role === 'Call Center Executive' ||
              employee.role === 'Call Center Manager';

            return (
              <Link
                key={employee.id}
                href={`/super-admin/users/${encodeRouteId(Number(employee.id))}`}
                className="-mx-2 flex flex-col gap-2.5 rounded-lg px-2 py-3.5 transition-colors first:mt-2 hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border text-xs font-bold',
                      index === 0
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted/60 text-foreground',
                    )}
                  >
                    {getInitials(employee.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{employee.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {employee.role} · {employee.city}
                    </p>
                  </div>
                </div>

                {isCallCenter ? (
                  <div className="flex shrink-0 items-center gap-3 text-xs tabular-nums">
                    <div className="text-right">
                      <p className="font-semibold text-foreground">
                        {formatNumber(employee.leads_handled ?? 0)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">leads handled</p>
                    </div>
                    <span className="h-6 w-px bg-border" />
                    <div className="text-right">
                      <p className="font-semibold text-success">
                        {formatNumber(employee.conversions ?? 0)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">conversions</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex shrink-0 items-center gap-3 text-xs tabular-nums">
                    <div className="text-right">
                      <p className="font-semibold text-foreground">
                        {formatNumber(employee.site_visits ?? 0)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">site visits</p>
                    </div>
                    <span className="h-6 w-px bg-border" />
                    <div className="text-right">
                      <p className="font-semibold text-success">
                        {formatNumber(employee.bookings ?? 0)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">bookings</p>
                    </div>
                  </div>
                )}
              </Link>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
