import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { CallCenterExecutivePage } from '@/features/crm-workspace/components/call-center-executive-page';

export const metadata: Metadata = {
  title: 'Call Center Executive Dashboard | EDNO Realty',
  description: 'Personal calling queue, follow-ups, first-call SLA countdown, performance, and recent activity.',
};

export default function Page() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading Call Center Executive Dashboard..." />
        </div>
      }
    >
      <CallCenterExecutivePage />
    </React.Suspense>
  );
}
