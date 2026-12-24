import * as React from 'react';
import type { Metadata } from 'next';
import { PartnerDashboardPage } from '@/features/partner-dashboard/components/partner-dashboard-page';

export const metadata: Metadata = {
  title: 'Partner Dashboard | Edno Realty',
  description: 'Partner Portal overview, commission summary, lead funnel, and activity feed.',
};

export default function PartnerDashboardRoute() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading dashboard...</div>}>
      <PartnerDashboardPage />
    </React.Suspense>
  );
}
