'use client';

import * as React from 'react';
import { getBuilderSidebarConfig } from '@/config/navigation';
import { RoleDashboardShell } from '@/components/layouts/app-sidebar';
import { useAuthStore } from '@/stores/auth-store';

export default function BuilderPortalLayout({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const displayName = user ? `${user.firstName} ${user.lastName}`.trim() || user.email : 'Builder Portal';
  const config = React.useMemo(() => getBuilderSidebarConfig(displayName), [displayName]);

  return <RoleDashboardShell config={config}>{children}</RoleDashboardShell>;
}
