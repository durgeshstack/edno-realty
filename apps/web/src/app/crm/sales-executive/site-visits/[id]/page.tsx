import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SalesExecutiveSiteVisitDetailPage } from '@/features/crm-workspace/components/sales-executive-site-visit-detail-page';

export const metadata: Metadata = {
  title: 'Site Visit Detail · Sales Executive | EDNO Realty',
  description: 'Full site visit details, feedback, rescheduling, and cancellation.',
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const svId = Number(id);
  if (!Number.isInteger(svId) || svId <= 0) notFound();
  return <SalesExecutiveSiteVisitDetailPage siteVisitId={svId} />;
}
