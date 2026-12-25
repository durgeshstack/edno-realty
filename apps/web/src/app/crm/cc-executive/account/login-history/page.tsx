import type { Metadata } from 'next';
import { CcExecutiveLoginHistoryPage } from '@/features/crm-workspace/components/cc-executive-login-history-page';

export const metadata: Metadata = {
  title: 'Login History · Call Center Executive | EDNO Realty',
  description: 'Review your account login attempts and IP history.',
};

export default function Page() {
  return <CcExecutiveLoginHistoryPage />;
}
