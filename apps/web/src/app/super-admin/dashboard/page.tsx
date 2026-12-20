import * as React from 'react';
import type { Metadata } from 'next';
import { SuperAdminDashboard } from '@/features/super-admin-dashboard/components/super-admin-dashboard';

export const metadata: Metadata = {
  title: 'Super Admin Dashboard | Edno Realty',
  description: 'Platform-wide overview across builders, projects, leads, commissions, and operations.',
};

export default function SuperAdminDashboardPage() {
  return (
    <React.Suspense fallback={null}>
      <SuperAdminDashboard />
    </React.Suspense>
  );
}
