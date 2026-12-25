import type { Metadata } from 'next';
import { SalesExecutiveLoginHistoryPage } from '@/features/crm-workspace/components/sales-executive-login-history-page';

export const metadata: Metadata = {
  title: 'Login History · Sales Executive | EDNO Realty',
  description: 'Review your account login attempts and IP history.',
};

export default function Page() {
  return <SalesExecutiveLoginHistoryPage />;
}
