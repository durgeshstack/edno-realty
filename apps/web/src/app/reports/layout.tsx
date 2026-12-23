'use client';

import * as React from 'react';
import { getCityAdminSidebarConfig, getSuperAdminSidebarConfig } from '@/config/navigation';
import { RoleDashboardShell } from '@/components/layouts/app-sidebar';
import { ImpersonationBanner } from '@/features/city-admins/components/impersonation-banner';
import { useAuthStore } from '@/stores/auth-store';

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.user?.role);
  const config = React.useMemo(
    () => (role === 'city_admin' ? getCityAdminSidebarConfig() : getSuperAdminSidebarConfig()),
    [role],
  );
  return (
    <>
      <ImpersonationBanner />
      <RoleDashboardShell config={config}>{children}</RoleDashboardShell>
    </>
  );
}
