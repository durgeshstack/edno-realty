import React from 'react';
import { SalesManagerBookingsPage } from '@/features/crm-workspace/components/sales-manager-subpages';

export default function Page() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading bookings…</div>}>
      <SalesManagerBookingsPage />
    </React.Suspense>
  );
}
