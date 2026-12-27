'use client';

import * as React from 'react';
import { getAccountantSidebarConfig } from '@/config/navigation';
import { RoleDashboardShell } from '@/components/layouts/app-sidebar';
import { ImpersonationBanner } from '@/features/city-admins/components/impersonation-banner';

export default function AccountantLayout({ children }: { children: React.ReactNode }) {
  const config = React.useMemo(() => getAccountantSidebarConfig(), []);
  return (
    <>
      <ImpersonationBanner />
      <RoleDashboardShell config={config}>{children}</RoleDashboardShell>
    </>
  );
}
