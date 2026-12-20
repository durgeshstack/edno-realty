import type { Metadata } from 'next';
import { CityDetailPage } from '@/features/cities/components/city-detail-page';
import { decodeRouteId } from '@/lib/url-id';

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
  const cityId = decodeRouteId(id);
  return <CityDetailPage cityId={cityId ?? -1} />;
}
