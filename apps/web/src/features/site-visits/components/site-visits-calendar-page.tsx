'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DropdownOption, SiteVisitCalendarResponse } from '@real-estate/shared';
import { StaticDropdown } from '@/components/common/static-dropdown';
import { PageContainer, PageHeader } from '@/components/layouts/page-sections';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { encodeRouteId } from '@/lib/url-id';
import { siteVisitsApi } from '../api/site-visits-api';
import type { SiteVisitExecutiveOption } from './site-visit-modals';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function SiteVisitsCalendarPage() {
  const now = new Date();
  const [month, setMonth] = React.useState(now.getMonth() + 1);
  const [year, setYear] = React.useState(now.getFullYear());
  const [view, setView] = React.useState<'month' | 'week'>('month');
  const [assignedTo, setAssignedTo] = React.useState('');
  const [executives, setExecutives] = React.useState<SiteVisitExecutiveOption[]>([]);
  const [calendar, setCalendar] = React.useState<SiteVisitCalendarResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  const loadCalendar = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [calRes, listRes] = await Promise.all([
        siteVisitsApi.calendar({
          month,
          year,
          view,
          assigned_to: assignedTo ? Number(assignedTo) : undefined,
        }),
        siteVisitsApi.list({ page: 1, limit: 1 }),
      ]);
      setCalendar(calRes);
      setExecutives(listRes.options.executives);
    } finally {
      setIsLoading(false);
    }
  }, [month, year, view, assignedTo]);

  React.useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const execOptions = React.useMemo<DropdownOption<string>[]>(
    () => [
      { value: '', label: 'All Executives' },
      ...executives.map((e) => ({ value: String(e.id), label: e.name })),
    ],
    [executives],
  );

  const goPrev = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNext = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const daysInMonth = new Date(year, month, 0).getDate();
  const dayMap = new Map(calendar?.days.map((d) => [d.date, d]) ?? []);
  const allDates = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    return { dayNum, dateStr, info: dayMap.get(dateStr) };
  });

  const visibleDates = view === 'week' ? allDates.slice(0, 7) : allDates;

  return (
    <PageContainer>
      <div className="mb-3">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/city-admin/site-visits">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Site Visits
          </Link>
        </Button>
      </div>

      <PageHeader
        title={`Site Visits Calendar · ${MONTH_NAMES[month - 1]} ${year}`}
        description="Monthly and weekly overview of scheduled, completed, and cancelled visits."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={goPrev} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const today = new Date();
                setMonth(today.getMonth() + 1);
                setYear(today.getFullYear());
              }}
            >
              Today
            </Button>
            <Button variant="outline" size="sm" onClick={goNext} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant={view === 'month' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setView('month')}
            >
              Month
            </Button>
            <Button
              variant={view === 'week' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setView('week')}
            >
              Week
            </Button>
            <div className="w-48">
              <StaticDropdown
                options={execOptions}
                value={assignedTo}
                onChange={(v) => setAssignedTo(typeof v === 'string' ? v : '')}
                placeholder="All Executives"
              />
            </div>
          </div>
        }
      />

      {isLoading ? (
        <div className="h-72 animate-pulse rounded-2xl bg-muted/60" />
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7">
            {visibleDates.map(({ dayNum, dateStr, info }) => (
              <Card key={dateStr} className="rounded-2xl border-border shadow-card">
                <CardContent className="space-y-2 p-3">
                  <div className="flex items-center justify-between">
                    <Link
                      href={`/city-admin/site-visits?date=${dateStr}`}
                      className="text-sm font-semibold text-foreground hover:text-primary"
                    >
                      {dayNum}
                    </Link>
                    {info && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                        {info.total}
                      </span>
                    )}
                  </div>
                  {info ? (
                    <div className="space-y-1 text-xs">
                      <div className="flex flex-wrap gap-1.5">
                        {info.completed > 0 && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                            {info.completed} done
                          </span>
                        )}
                        {info.scheduled > 0 && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                            {info.scheduled} sched
                          </span>
                        )}
                        {info.cancelled > 0 && (
                          <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-destructive">
                            {info.cancelled} canc
                          </span>
                        )}
                      </div>
                      <div className="space-y-1 pt-1">
                        {info.visits.slice(0, 3).map((v) => (
                          <Link
                            key={v.id}
                            href={`/city-admin/site-visits/${encodeRouteId(v.id)}`}
                            className="block truncate rounded bg-muted/50 px-1.5 py-0.5 text-[11px] text-foreground hover:bg-muted"
                          >
                            {v.scheduled_time ?? ''} {v.customer_name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="py-2 text-xs text-muted-foreground/60">No visits</div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {calendar && (
            <Card className="rounded-2xl border-border shadow-card">
              <CardContent className="flex flex-wrap items-center gap-6 p-4 text-sm">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <Calendar className="h-4 w-4 text-primary" />
                  <span>
                    Summary · {MONTH_NAMES[month - 1]} {year}
                  </span>
                </div>
                <div>Total: {calendar.summary.total_visits}</div>
                <div className="text-amber-600 dark:text-amber-400">
                  Scheduled: {calendar.summary.scheduled}
                </div>
                <div className="text-emerald-600 dark:text-emerald-400">
                  Completed: {calendar.summary.completed}
                </div>
                <div className="text-destructive">Cancelled: {calendar.summary.cancelled}</div>
                <div className="text-muted-foreground">No-show: {calendar.summary.no_show}</div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </PageContainer>
  );
}
