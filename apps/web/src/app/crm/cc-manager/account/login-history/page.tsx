import type { Metadata } from 'next';
import { CcManagerLoginHistoryPage } from '@/features/crm-workspace/components/cc-manager-login-history-page';

export const metadata: Metadata = {
  title: 'Login History · Call Center Manager | EDNO Realty',
  description: 'Review your account login attempts and IP history.',
};

export default function Page() {
  return <CcManagerLoginHistoryPage />;
}
