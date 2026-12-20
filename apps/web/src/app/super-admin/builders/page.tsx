import * as React from 'react';
import type { Metadata } from 'next';
import { BuildersListPage } from '@/features/builders/components/builders-list-page';

export const metadata: Metadata = {
  title: 'Builders | Super Admin | Edno Realty',
  description: 'Onboard builder companies, manage multi-city mappings, agreements, and access.',
};

export default function SuperAdminBuildersPage() {
  return (
    <React.Suspense fallback={null}>
      <BuildersListPage />
    </React.Suspense>
  );
}
