import type { Metadata } from 'next';
import { SalesExecutiveActivityPage } from '@/features/crm-workspace/components/sales-executive-activity-page';

export const metadata: Metadata = {
  title: 'Activity Feed · Sales Executive | EDNO Realty',
  description: 'Review your recent calls, site visits, bookings, and lead status updates.',
};

export default function Page() {
  return <SalesExecutiveActivityPage />;
}
