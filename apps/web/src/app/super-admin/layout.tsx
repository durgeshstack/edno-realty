'use client';

import * as React from 'react';
import { getSuperAdminSidebarConfig } from '@/config/navigation';
import { RoleDashboardShell } from '@/components/layouts/app-sidebar';

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const config = React.useMemo(() => getSuperAdminSidebarConfig(), []);
  return <RoleDashboardShell config={config}>{children}</RoleDashboardShell>;
}
