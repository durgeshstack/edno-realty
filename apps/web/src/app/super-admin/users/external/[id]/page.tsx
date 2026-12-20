import type { Metadata } from 'next';
import { ExternalUserDetailPage } from '@/features/external-users/components/external-user-detail-page';
import { decodeRouteId } from '@/lib/url-id';

export const metadata: Metadata = {
  title: 'External User Detail | Super Admin | Edno Realty',
  description: 'External user metadata, invite history, active sessions, and audit log.',
};

export default async function SuperAdminExternalUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const userId = decodeRouteId(id);
  return <ExternalUserDetailPage userId={userId ?? -1} />;
}
