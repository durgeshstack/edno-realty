import type { Metadata } from 'next';
import { AccountSiteVisitsPage } from '@/features/customer-account/components/account-site-visits-page';

export const metadata: Metadata = {
  title: 'My Site Visits | EDNO Realty',
};

export default function CustomerSiteVisitsRoute() {
  return <AccountSiteVisitsPage />;
}
