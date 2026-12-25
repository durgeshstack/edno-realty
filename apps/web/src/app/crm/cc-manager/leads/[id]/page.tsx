import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CcManagerLeadDetailPage } from '@/features/crm-workspace/components/cc-manager-lead-detail-page';

export const metadata: Metadata = {
  title: 'Lead Detail · Call Center Manager | EDNO Realty',
  description: 'Lead context, partner attribution lock, call recordings, follow-up oversight, and sales transfer.',
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const leadId = Number(id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    notFound();
  }
  return <CcManagerLeadDetailPage leadId={leadId} />;
}
