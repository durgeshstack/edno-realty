import * as React from 'react';
import type { Metadata } from 'next';
import { ExternalUsersListPage } from '@/features/external-users/components/external-users-list-page';

export const metadata: Metadata = {
  title: 'External Users | Super Admin | Edno Realty',
  description: 'Manage central Accountant and Marketing accounts.',
};

export default function SuperAdminExternalUsersPage() {
  return (
    <React.Suspense fallback={null}>
      <ExternalUsersListPage />
    </React.Suspense>
  );
}
