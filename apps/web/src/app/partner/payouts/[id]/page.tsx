import { PartnerPayoutDetailPage } from '@/features/partner-payouts/components/partner-payout-detail-page';

export default async function PartnerPayoutDetailRoutePage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.JSX.Element> {
  const { id } = await params;
  return <PartnerPayoutDetailPage rawId={id} />;
}
