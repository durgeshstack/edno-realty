import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CcManagerExecutiveFollowupsPage } from '@/features/crm-workspace/components/cc-manager-executive-followups-page';

export const metadata: Metadata = {
  title: 'Executive Follow-ups · Call Center Manager | EDNO Realty',
  description: 'Paginated follow-up oversight log for a Call Center Executive.',
};

export default async function Page({ params }: { params: Promise<{ executiveId: string }> }) {
  const { executiveId } = await params;
  const id = Number(executiveId);
  if (!Number.isInteger(id) || id <= 0) {
    notFound();
  }
  return <CcManagerExecutiveFollowupsPage executiveId={id} />;
}
