'use client';

import * as React from 'react';
import { getPartnerSidebarConfig } from '@/config/navigation';
import { RoleDashboardShell } from '@/components/layouts/app-sidebar';
import { useAuthStore } from '@/stores/auth-store';

export default function PartnerPortalLayout({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const displayName = user ? `${user.firstName} ${user.lastName}`.trim() || user.email : 'Partner Portal';
  const config = React.useMemo(() => getPartnerSidebarConfig(displayName), [displayName]);

  return <RoleDashboardShell config={config}>{children}</RoleDashboardShell>;
}
