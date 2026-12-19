'use client';

import * as React from 'react';
import { getCityAdminSidebarConfig } from '@/config/navigation';
import { RoleDashboardShell } from '@/components/layouts/app-sidebar';

export default function CityAdminLayout({ children }: { children: React.ReactNode }) {
  const config = React.useMemo(() => getCityAdminSidebarConfig('Jaipur'), []);
  return <RoleDashboardShell config={config}>{children}</RoleDashboardShell>;
}
