import * as React from 'react';
import { ReportViewPage } from '@/features/reports/components/report-view-page';

export default async function ReportDetailRoute({
  params,
}: {
  params: Promise<{ reportSlug: string }>;
}) {
  const { reportSlug } = await params;
  return (
    <React.Suspense
      fallback={
        <div className="p-8 text-sm text-muted-foreground">Loading report...</div>
      }
    >
      <ReportViewPage reportSlug={reportSlug} />
    </React.Suspense>
  );
}
