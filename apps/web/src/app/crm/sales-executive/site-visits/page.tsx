import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { SalesExecutiveSiteVisitsListPage } from '@/features/crm-workspace/components/sales-executive-site-visits-list-page';

export const metadata: Metadata = {
  title: 'My Site Visits · Sales Executive | EDNO Realty',
  description: 'Manage your scheduled, completed, cancelled, and upcoming site visits with list and calendar views.',
};

export default function Page() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading My Site Visits..." />
        </div>
      }
    >
      <SalesExecutiveSiteVisitsListPage />
    </React.Suspense>
  );
}
