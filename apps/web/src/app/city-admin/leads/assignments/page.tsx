import { LeadsListPage } from '@/features/leads/components/leads-list-page';

export default function CityAdminLeadAssignmentsPage() {
  return (
    <LeadsListPage
      initialStatus="new"
      pageTitle="Assignment Queue"
      pageDescription="Unassigned new leads in your city awaiting assignment to Call Center or Sales."
    />
  );
}
