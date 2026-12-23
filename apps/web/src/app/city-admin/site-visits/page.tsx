import { SiteVisitsListPage } from '@/features/site-visits/components/site-visits-list-page';

export default async function CityAdminSiteVisitsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  return <SiteVisitsListPage initialDate={date} />;
}
