import * as React from 'react';
import type { Metadata } from 'next';
import { RolesListPage } from '@/features/roles/components/roles-list-page';

export const metadata: Metadata = {
  title: 'Roles & Permissions | Super Admin | Edno Realty',
  description: 'Manage external roles, permission matrices, cloning, and audit history.',
};

export default function SuperAdminRolesPage() {
  return (
    <React.Suspense fallback={null}>
      <RolesListPage />
    </React.Suspense>
  );
}
