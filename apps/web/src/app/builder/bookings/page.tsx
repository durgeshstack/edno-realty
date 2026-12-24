import * as React from 'react';
import { BuilderBookingsPage } from '@/features/builder-bookings/components/builder-bookings-page';

export default function BuilderBookingsRoute() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading bookings...</div>}>
      <BuilderBookingsPage />
    </React.Suspense>
  );
}
