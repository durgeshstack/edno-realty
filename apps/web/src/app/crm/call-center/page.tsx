import type { Metadata } from 'next';
import { CallCenterExecutivePage } from '@/features/crm-workspace/components/call-center-executive-page';

export const metadata: Metadata = {
  title: 'Call Center Executive CRM | EDNO Realty',
  description: 'First-line calling queue, SLA tracking, disposition logging, and Sales handoff workspace.',
};

export default function Page() {
  return <CallCenterExecutivePage />;
}
