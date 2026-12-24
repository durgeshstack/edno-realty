import type { Metadata } from 'next';
import { PartnerBookingsPage } from '@/features/partner-bookings/components/partner-bookings-page';

export const metadata: Metadata = {
  title: 'My Bookings | Partner Portal | Edno Realty',
  description: 'View your attributed property bookings and commission status.',
};

export default function PartnerBookingsRoute() {
  return <PartnerBookingsPage />;
}
