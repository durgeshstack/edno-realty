import { Suspense } from 'react';
import { AccountantDashboardPage } from '@/features/accountant-dashboard/components/accountant-dashboard-page';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AccountantDashboardPage />
    </Suspense>
  );
}
