'use client';

import * as React from 'react';
import { getSuperAdminSidebarConfig } from '@/config/navigation';
import { RoleDashboardShell } from '@/components/layouts/app-sidebar';
import { ImpersonationBanner } from '@/features/city-admins/components/impersonation-banner';

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const config = React.useMemo(() => getSuperAdminSidebarConfig(), []);
  return (
    <>
      <ImpersonationBanner />
      <RoleDashboardShell config={config}>{children}</RoleDashboardShell>
    </>
  );
}
