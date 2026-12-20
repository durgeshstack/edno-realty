import type { Metadata } from 'next';
import { CityDetailPage } from '@/features/cities/components/city-detail-page';

export const metadata: Metadata = {
  title: 'City Detail | Super Admin | Edno Realty',
  description: 'City details, admin assignment, statistics, and audit activity log.',
};

export default async function SuperAdminCityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cityId = Number(id);
  return <CityDetailPage cityId={Number.isFinite(cityId) ? cityId : -1} />;
}
