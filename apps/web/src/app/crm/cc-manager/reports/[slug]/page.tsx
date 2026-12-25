import * as React from 'react';
import type { Metadata } from 'next';
import { LoadingState } from '@/components/common/states';
import { CcManagerReportViewPage } from '@/features/crm-workspace/components/cc-manager-report-view-page';

export const metadata: Metadata = {
  title: 'Report View · Call Center Manager | EDNO Realty',
  description: 'Interactive chart, sortable table, drill-downs, and Excel export for Call Center reports.',
};

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading report..." />
        </div>
      }
    >
      <CcManagerReportViewPage reportSlug={slug} />
    </React.Suspense>
  );
}
