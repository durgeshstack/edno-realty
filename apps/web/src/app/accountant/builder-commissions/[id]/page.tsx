import { BuilderCommissionDetailPage } from '@/features/finance/components/builder-commission-detail-page';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BuilderCommissionDetailPage id={Number(id)} backHref="/accountant/builder-commissions" />;
}
