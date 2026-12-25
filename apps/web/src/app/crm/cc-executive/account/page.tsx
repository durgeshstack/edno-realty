import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { CcExecutiveAccountPage } from '@/features/crm-workspace/components/cc-executive-account-page';

export const metadata: Metadata = {
  title: 'My Account · Call Center Executive | EDNO Realty',
  description: 'Manage your profile, password, optional 2FA, active sessions, login history, and notifications.',
};

export default function Page() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading account..." />
        </div>
      }
    >
      <CcExecutiveAccountPage />
    </React.Suspense>
  );
}
