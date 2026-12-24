import * as React from 'react';
import { BuilderProjectsPage } from '@/features/builder-projects/components/builder-projects-page';

export default function Page() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading projects...</div>}>
      <BuilderProjectsPage />
    </React.Suspense>
  );
}
