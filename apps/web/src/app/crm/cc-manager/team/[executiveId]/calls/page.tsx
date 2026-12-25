import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CcManagerExecutiveCallsPage } from '@/features/crm-workspace/components/cc-manager-executive-calls-page';

export const metadata: Metadata = {
  title: 'Executive Calls · Call Center Manager | EDNO Realty',
  description: 'Paginated call log and recording playback for a Call Center Executive.',
};

export default async function Page({ params }: { params: Promise<{ executiveId: string }> }) {
  const { executiveId } = await params;
  const id = Number(executiveId);
  if (!Number.isInteger(id) || id <= 0) {
    notFound();
  }
  return <CcManagerExecutiveCallsPage executiveId={id} />;
}
