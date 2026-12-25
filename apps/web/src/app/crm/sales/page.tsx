import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { SalesExecutivePage } from '@/features/crm-workspace/components/sales-executive-page';

export const metadata: Metadata = {
  title: 'Sales Executive Dashboard | EDNO Realty',
  description: 'Personal sales pipeline, today and upcoming site visits, bookings in progress, and performance summary.',
};

export default function Page() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading Sales Executive Dashboard..." />
        </div>
      }
    >
      <SalesExecutivePage />
    </React.Suspense>
  );
}
