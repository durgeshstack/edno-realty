import type { Metadata } from 'next';
import { CallCenterManagerPage } from '@/features/crm-workspace/components/call-center-manager-page';

export const metadata: Metadata = {
  title: 'Call Center Manager CRM | EDNO Realty',
  description: 'Call center queues, 15-minute SLA escalations, audited lead routing, and team reports.',
};

export default function Page() {
  return <CallCenterManagerPage />;
}
