import type { Metadata } from 'next';
import { AccountProfilePage } from '@/features/customer-account/components/account-profile-page';

export const metadata: Metadata = {
  title: 'Profile & Sessions | EDNO Realty',
};

export default function CustomerProfileRoute() {
  return <AccountProfilePage />;
}
