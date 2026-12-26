import React from 'react';
import { SalesManagerSiteVisitsPage } from '@/features/crm-workspace/components/sales-manager-subpages';

export default function Page() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading site visits…</div>}>
      <SalesManagerSiteVisitsPage />
    </React.Suspense>
  );
}
