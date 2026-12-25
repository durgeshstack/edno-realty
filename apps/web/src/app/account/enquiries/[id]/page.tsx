import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountEnquiryDetailPage } from '@/features/customer-account/components/account-enquiry-detail-page';

export const metadata: Metadata = {
  title: 'Enquiry Details | EDNO Realty',
};

export default async function CustomerEnquiryDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const numId = Number(id);
  if (!Number.isInteger(numId) || numId <= 0) {
    notFound();
  }
  return <AccountEnquiryDetailPage id={numId} />;
}
