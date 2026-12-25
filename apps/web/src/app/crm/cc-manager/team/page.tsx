import type { Metadata } from 'next';
import { CcManagerTeamListPage } from '@/features/crm-workspace/components/cc-manager-team-list-page';

export const metadata: Metadata = {
  title: 'Team Management · Call Center Manager | EDNO Realty',
  description: 'View-only oversight of your Call Center Executives, workload capacity, SLA compliance, and bulk lead rebalancing.',
};

export default function Page() {
  return <CcManagerTeamListPage />;
}
