import type { Metadata } from 'next';
import { CcExecutiveActivityPage } from '@/features/crm-workspace/components/cc-executive-activity-page';

export const metadata: Metadata = {
  title: 'My Activity · Call Center Executive | EDNO Realty',
  description: 'Review your recent calls, follow-ups, escalations, and lead status updates.',
};

export default function Page() {
  return <CcExecutiveActivityPage />;
}
