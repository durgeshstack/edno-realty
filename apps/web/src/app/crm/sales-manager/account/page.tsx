import React from 'react';
import { SalesManagerAccountPage } from '@/features/crm-workspace/components/sales-manager-account-page';

export default function Page() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading account…</div>}>
      <SalesManagerAccountPage />
    </React.Suspense>
  );
}
