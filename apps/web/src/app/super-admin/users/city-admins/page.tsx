import * as React from 'react';
import type { Metadata } from 'next';
import { CityAdminsListPage } from '@/features/city-admins/components/city-admins-list-page';

export const metadata: Metadata = {
  title: 'City Admins | Super Admin | Edno Realty',
  description: 'Invite-based City Admin creation, city assignment, force logout, and impersonation.',
};

export default function SuperAdminCityAdminsPage() {
  return (
    <React.Suspense fallback={null}>
      <CityAdminsListPage />
    </React.Suspense>
  );
}
