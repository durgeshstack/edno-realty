import type { Metadata } from 'next';
import { SalesExecutivePage } from '@/features/crm-workspace/components/sales-executive-page';

export const metadata: Metadata = {
  title: 'Sales Executive CRM | EDNO Realty',
  description: 'Site visits, 16-stage sales pipeline, follow-ups, and offline booking entry.',
};

export default function Page() {
  return <SalesExecutivePage />;
}
