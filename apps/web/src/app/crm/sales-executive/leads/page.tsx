import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { SalesExecutiveLeadsListPage } from '@/features/crm-workspace/components/sales-executive-leads-list-page';

export const metadata: Metadata = {
  title: 'My Leads · Sales Executive | EDNO Realty',
  description: 'Manage your assigned sales leads, schedule site visits, create bookings, and track follow-ups.',
};

export default function Page() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading My Leads..." />
        </div>
      }
    >
      <SalesExecutiveLeadsListPage />
    </React.Suspense>
  );
}
