import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { CcExecutiveLeadsListPage } from '@/features/crm-workspace/components/cc-executive-leads-list-page';

export const metadata: Metadata = {
  title: 'My Leads · Call Center Executive | EDNO Realty',
  description: 'View and call your assigned leads, track SLA deadlines, schedule follow-ups, and escalate to your CC Manager.',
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
      <CcExecutiveLeadsListPage />
    </React.Suspense>
  );
}
