import type { Metadata } from 'next';
import { AccountEnquiriesPage } from '@/features/customer-account/components/account-enquiries-page';

export const metadata: Metadata = {
  title: 'My Enquiries | EDNO Realty',
};

export default function CustomerEnquiriesRoute() {
  return <AccountEnquiriesPage />;
}
