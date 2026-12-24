import * as React from 'react';
import { BuilderDashboardPage } from '@/features/builder-dashboard/components/builder-dashboard-page';

export default function BuilderDashboardRoutePage(): React.JSX.Element {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading dashboard...</div>}>
      <BuilderDashboardPage />
    </React.Suspense>
  );
}
