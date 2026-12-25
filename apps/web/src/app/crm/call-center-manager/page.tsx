import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { CallCenterManagerPage } from '@/features/crm-workspace/components/call-center-manager-page';

export const metadata: Metadata = {
  title: 'Call Center Manager Dashboard | EDNO Realty',
  description:
    'Own-team KPIs, lead queue breakdown, SLA monitor, executive performance, capacity, follow-ups, and team activity feed.',
};

export default function Page() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading Call Center Manager Dashboard..." />
        </div>
      }
    >
      <CallCenterManagerPage />
    </React.Suspense>
  );
}
