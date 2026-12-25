import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CcManagerExecutiveDetailPage } from '@/features/crm-workspace/components/cc-manager-executive-detail-page';

export const metadata: Metadata = {
  title: 'Executive Detail · Call Center Manager | EDNO Realty',
  description: 'Executive profile, performance metrics, workload capacity, SLA compliance, activity log, and bulk lead rebalancing.',
};

export default async function Page({ params }: { params: Promise<{ executiveId: string }> }) {
  const { executiveId } = await params;
  const id = Number(executiveId);
  if (!Number.isInteger(id) || id <= 0) {
    notFound();
  }
  return <CcManagerExecutiveDetailPage executiveId={id} />;
}
