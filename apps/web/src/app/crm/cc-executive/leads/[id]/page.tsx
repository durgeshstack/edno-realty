import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CcExecutiveLeadDetailPage } from '@/features/crm-workspace/components/cc-executive-lead-detail-page';

export const metadata: Metadata = {
  title: 'Lead Detail · Call Center Executive | EDNO Realty',
  description: 'Log calls, update lead status, schedule follow-ups, and review lead activity timeline.',
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const leadId = Number(id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    notFound();
  }
  return <CcExecutiveLeadDetailPage leadId={leadId} />;
}
