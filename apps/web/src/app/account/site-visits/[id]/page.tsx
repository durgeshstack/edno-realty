import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountSiteVisitDetailPage } from '@/features/customer-account/components/account-site-visit-detail-page';

export const metadata: Metadata = {
  title: 'Site Visit Details | EDNO Realty',
};

export default async function CustomerSiteVisitDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    notFound();
  }
  return <AccountSiteVisitDetailPage id={numId} />;
}
