import Link from 'next/link';
import { Briefcase, Building2, FolderKanban, UserCheck, Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { formatNumber } from '../data/mock-dashboard-data';
import type { KpiSummaryPayload } from '../types';
import { DeltaBadge } from './delta-badge';

interface KpiCardViewModel {
  id: 'builders' | 'projects' | 'partners' | 'employees' | 'customers';
  label: string;
  primaryValue: number;
  subLabel: string;
  metaText: string;
  deltaPercent: number | null;
  href: string;
  icon: typeof Building2;
}

function buildKpiCards(summary: KpiSummaryPayload): KpiCardViewModel[] {
  return [
    {
      id: 'builders',
      label: 'Total Builders',
      primaryValue: summary.builders.active,
      subLabel: 'active',
      metaText: `${formatNumber(summary.builders.total)} total`,
      deltaPercent: summary.builders.delta_percent,
      href: '/super-admin/builders',
      icon: Building2,
    },
    {
      id: 'projects',
      label: 'Total Projects',
      primaryValue: summary.projects.published,
      subLabel: 'published',
      metaText: `${formatNumber(summary.projects.draft)} draft · ${formatNumber(summary.projects.total)} total`,
      deltaPercent: summary.projects.delta_percent,
      href: '/super-admin/projects',
      icon: FolderKanban,
    },
    {
      id: 'partners',
      label: 'Total Partners',
      primaryValue: summary.partners.approved,
      subLabel: 'approved',
      metaText: `${formatNumber(summary.partners.pending)} pending · ${formatNumber(summary.partners.total)} total`,
      deltaPercent: summary.partners.delta_percent,
      href: '/super-admin/partners',
      icon: Briefcase,
    },
    {
      id: 'employees',
      label: 'Total Employees',
      primaryValue: summary.employees.total,
      subLabel: 'internal',
      metaText: `${formatNumber(summary.employees.active)} active`,
      deltaPercent: summary.employees.delta_percent,
      href: '/super-admin/employees',
      icon: UserCheck,
    },
    {
      id: 'customers',
      label: 'Total Customers',
      primaryValue: summary.customers.total,
      subLabel: 'total',
      metaText: `+${formatNumber(summary.customers.new_this_period)} new this period`,
      deltaPercent: summary.customers.delta_percent,
      href: '/super-admin/customers',
      icon: Users,
    },
  ];
}

interface KpiOverviewStripProps {
  summary: KpiSummaryPayload;
}

export function KpiOverviewStrip({ summary }: KpiOverviewStripProps) {
  const cards = buildKpiCards(summary);

  return (
    <section
      aria-label="Key platform metrics"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
    >
      {cards.map((card) => {
        const Icon = card.icon;

        return (
          <Link key={card.id} href={card.href} className="group focus:outline-none">
            <Card className="flex h-full flex-col justify-between gap-4 p-5 transition-all group-hover:border-primary/40 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {card.label}
                  </p>
                  <div className="flex items-baseline gap-1.5">
                    <p className="text-3xl font-bold tabular-nums tracking-tight text-foreground">
                      {formatNumber(card.primaryValue)}
                    </p>
                    <span className="text-xs font-medium text-muted-foreground">{card.subLabel}</span>
                  </div>
                  <p className="truncate text-[11px] tabular-nums text-muted-foreground">
                    {card.metaText}
                  </p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/60 text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="h-5 w-5" />
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <DeltaBadge value={card.deltaPercent} />
                <span className="truncate text-muted-foreground">vs previous period</span>
              </div>
            </Card>
          </Link>
        );
      })}
    </section>
  );
}
