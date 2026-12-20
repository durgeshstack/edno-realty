import type { Metadata } from 'next';
import { BuilderDetailPage } from '@/features/builders/components/builder-detail-page';
import { decodeRouteId } from '@/lib/url-id';

export const metadata: Metadata = {
  title: 'Builder Detail | Super Admin | Edno Realty',
  description: 'Builder profile, agreement document, city mappings, projects, and audit log.',
};

export default async function SuperAdminBuilderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const builderId = decodeRouteId(id);
  return <BuilderDetailPage builderId={builderId ?? -1} />;
}
