import type { Metadata } from 'next';
import { SalesExecutiveBookingsPage } from '@/features/crm-workspace/components/sales-executive-bookings-page';

export const metadata: Metadata = {
  title: 'Bookings · Sales Executive | EDNO Realty',
  description: 'Track your bookings pending builder confirmation and CRM verification.',
};

export default function Page() {
  return <SalesExecutiveBookingsPage />;
}
