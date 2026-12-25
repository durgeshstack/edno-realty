import type { Metadata } from 'next';
import { CcManagerReportsLandingPage } from '@/features/crm-workspace/components/cc-manager-reports-landing-page';

export const metadata: Metadata = {
  title: 'Reports Center · Call Center Manager | EDNO Realty',
  description: '10 call center operational reports covering leads, team, SLA, follow-ups, calls, and conversions.',
};

export default function Page() {
  return <CcManagerReportsLandingPage />;
}
