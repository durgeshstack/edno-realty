import * as React from 'react';
import { BuilderInventoryPage } from '@/features/builder-inventory/components/builder-inventory-page';

export default function Page() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading inventory...</div>}>
      <BuilderInventoryPage />
    </React.Suspense>
  );
}
