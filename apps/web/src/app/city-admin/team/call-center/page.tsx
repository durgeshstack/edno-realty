import { EmployeesListPage } from '@/features/employees/components/employees-list-page';

export default function CityAdminCallCenterTeamPage() {
  return (
    <EmployeesListPage
      initialRoleFilter="call_center_executive"
      pageTitle="Call Center Team"
      pageDescription="Manage Call Center Managers and Call Center Executives in your city."
      defaultAddRole="call_center_executive"
    />
  );
}
