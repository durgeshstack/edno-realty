import * as React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LoadingState } from '@/components/common/states';
import { SalesExecutiveLeadDetailPage } from '@/features/crm-workspace/components/sales-executive-lead-detail-page';

export const metadata: Metadata = {
  title: 'Lead Detail · Sales Executive | EDNO Realty',
  description: 'Full sales lead workflow: calls, follow-ups, site visits, bookings, and escalation.',
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const leadId = Number(id);
  if (!Number.isInteger(leadId) || leadId <= 0) notFound();
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-surface">
          <LoadingState label="Loading lead details..." />
        </div>
      }
    >
      <SalesExecutiveLeadDetailPage leadId={leadId} />
    </React.Suspense>
  );
}
