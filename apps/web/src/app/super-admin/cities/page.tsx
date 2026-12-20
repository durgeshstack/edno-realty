import * as React from 'react';
import type { Metadata } from 'next';
import { CitiesListPage } from '@/features/cities/components/cities-list-page';

export const metadata: Metadata = {
  title: 'Cities | Super Admin | Edno Realty',
  description: 'Manage operating cities, assign city admins, and bulk import cities via CSV.',
};

export default function SuperAdminCitiesPage() {
  return (
    <React.Suspense fallback={null}>
      <CitiesListPage />
    </React.Suspense>
  );
}
