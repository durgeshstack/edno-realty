import type { Metadata } from 'next';
import { AccountDashboardPage } from '@/features/customer-account/components/account-dashboard-page';

export const metadata: Metadata = {
  title: 'My Account | EDNO Realty',
};

export default function CustomerAccountDashboardRoute() {
  return <AccountDashboardPage />;
}
