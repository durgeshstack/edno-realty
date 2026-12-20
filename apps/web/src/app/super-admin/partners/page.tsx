import * as React from 'react';
import { PartnersListPage } from '@/features/partners/components/partners-list-page';

export default function SuperAdminPartnersPage(): React.JSX.Element {
  return (
    <React.Suspense fallback={null}>
      <PartnersListPage />
    </React.Suspense>
  );
}
