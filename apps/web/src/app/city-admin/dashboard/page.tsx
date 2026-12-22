import { Suspense } from 'react';
import { CityAdminDashboard } from '@/features/city-admin-dashboard/components/city-admin-dashboard';

export default function CityAdminDashboardPage() {
  return (
    <Suspense fallback={null}>
      <CityAdminDashboard />
    </Suspense>
  );
}
