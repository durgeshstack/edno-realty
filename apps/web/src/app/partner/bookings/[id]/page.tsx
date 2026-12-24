import type { Metadata } from 'next';
import { PartnerBookingDetailPage } from '@/features/partner-bookings/components/partner-booking-detail-page';

export const metadata: Metadata = {
  title: 'Booking Detail | Partner Portal | Edno Realty',
  description: 'Read-only booking timeline, unit details, and commission status.',
};

export default async function PartnerBookingDetailRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PartnerBookingDetailPage encodedId={id} />;
}
