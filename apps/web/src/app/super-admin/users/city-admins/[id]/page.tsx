import type { Metadata } from 'next';
import { CityAdminDetailPage } from '@/features/city-admins/components/city-admin-detail-page';
import { decodeRouteId } from '@/lib/url-id';

export const metadata: Metadata = {
  title: 'City Admin Detail | Super Admin | Edno Realty',
  description: 'City Admin profile, invite history, active sessions, impersonation, and audit log.',
};

export default async function SuperAdminCityAdminDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const userId = decodeRouteId(id);
  return <CityAdminDetailPage userId={userId ?? -1} />;
}
