import type { Metadata } from 'next';
import { SalesManagerPage } from '@/features/crm-workspace/components/sales-manager-page';

export const metadata: Metadata = {
  title: 'Sales Manager CRM | EDNO Realty',
  description: 'Sales team oversight, conversion tracking, clawback watch, and dual-verification exceptions.',
};

export default function Page() {
  return <SalesManagerPage />;
}
