import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { CcManagerLeadsListPage } from '@/features/crm-workspace/components/cc-manager-leads-list-page';

export const metadata: Metadata = {
  title: 'Leads Queue · Call Center Manager | EDNO Realty',
  description: 'Manage unassigned and team-assigned call center leads, SLA tracking, bulk assign, and sales handoff.',
};

export default function Page() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading Call Center Leads..." />
        </div>
      }
    >
      <CcManagerLeadsListPage />
    </React.Suspense>
  );
}
