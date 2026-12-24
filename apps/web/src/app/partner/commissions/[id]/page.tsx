import { PartnerCommissionDetailPage } from '@/features/partner-commission/components/partner-commission-detail-page';

export default async function PartnerCommissionDetailRoutePage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  return <PartnerCommissionDetailPage rawId={id} />;
}
